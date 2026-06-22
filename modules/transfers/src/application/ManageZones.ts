import type { Clock, EventPublisher, IdGenerator } from '@move/shared/application';
import { TRANSFER_ZONE_DELETED, TRANSFER_ZONE_UPSERTED } from '@move/shared/domain';

import { TransfersNotFoundError, TransfersValidationError } from '../domain/errors';
import {
    boundaryVerticesToGeoJsonPolygon,
    validateBoundaryVertices,
    type ZoneBoundaryVertex,
} from '../domain/zoneBoundary';
import { ZoneType, type Zone } from '../domain/Zone';
import type { ZoneRepository } from './ports/ZoneRepository';

export interface ManageZonesDeps {
    clock: Clock;
    idGenerator: IdGenerator;
    zoneRepository: ZoneRepository;
    eventPublisher: EventPublisher;
}

export interface CreateZoneInput {
    name: string;
    type: ZoneType;
    boundaryVertices: ZoneBoundaryVertex[];
}

export interface UpdateZoneInput extends CreateZoneInput {
    zoneId: string;
}

/**
 * Admin CRUD for geographic zones.
 * Accepts simple boundary vertices; persists GeoJSON internally for Turf.
 */
export class ManageZones {
    constructor(private readonly deps: ManageZonesDeps) {}

    list(): Promise<Zone[]> {
        return this.deps.zoneRepository.list();
    }

    async get(zoneId: string): Promise<Zone> {
        this.validateId(zoneId, 'zoneId');
        const zone = await this.deps.zoneRepository.findById(zoneId.trim());
        if (!zone) {
            throw new TransfersNotFoundError('Zone does not exist.');
        }
        return zone;
    }

    async create(input: CreateZoneInput): Promise<Zone> {
        const polygon = this.parseBoundary(input);

        const now = this.deps.clock.now();
        const zone: Zone = {
            id: this.deps.idGenerator.next(),
            name: input.name.trim(),
            type: input.type,
            polygon,
            createdAt: now,
            updatedAt: now,
        };

        await this.deps.zoneRepository.save(zone);
        await this.publishZoneUpserted(zone);
        return zone;
    }

    async update(input: UpdateZoneInput): Promise<Zone> {
        this.validateId(input.zoneId, 'zoneId');
        const polygon = this.parseBoundary(input);

        const zone = await this.get(input.zoneId.trim());
        zone.name = input.name.trim();
        zone.type = input.type;
        zone.polygon = polygon;
        zone.updatedAt = this.deps.clock.now();

        await this.deps.zoneRepository.save(zone);
        await this.publishZoneUpserted(zone);
        return zone;
    }

    async delete(zoneId: string): Promise<void> {
        this.validateId(zoneId, 'zoneId');
        const trimmedId = zoneId.trim();
        const deleted = await this.deps.zoneRepository.delete(trimmedId);
        if (!deleted) {
            throw new TransfersNotFoundError('Zone does not exist.');
        }

        try {
            await this.deps.eventPublisher.publish({
                topic: TRANSFER_ZONE_DELETED,
                payload: { zoneId: trimmedId },
                occurredAt: this.deps.clock.now(),
            });
        } catch (error) {
            console.error('[transfers] failed to publish transfers.zone.deleted', error);
        }
    }

    private parseBoundary(input: CreateZoneInput) {
        const errors: string[] = [];

        if (!input.name?.trim()) {
            errors.push('name is required.');
        }
        if (!isZoneType(input.type)) {
            errors.push('type must be "red" or "preferential".');
        }
        errors.push(...validateBoundaryVertices(input.boundaryVertices));

        if (errors.length > 0) {
            throw new TransfersValidationError(errors);
        }

        return boundaryVerticesToGeoJsonPolygon(input.boundaryVertices);
    }

    private validateId(id: string, fieldName: string): void {
        if (!id?.trim()) {
            throw new TransfersValidationError([`${fieldName} is required.`]);
        }
    }

    private async publishZoneUpserted(zone: Zone): Promise<void> {
        try {
            await this.deps.eventPublisher.publish({
                topic: TRANSFER_ZONE_UPSERTED,
                payload: {
                    zoneId: zone.id,
                    name: zone.name,
                    type: zone.type,
                    polygon: zone.polygon,
                },
                occurredAt: zone.updatedAt,
            });
        } catch (error) {
            console.error('[transfers] failed to publish transfers.zone.upserted', error);
        }
    }
}

function isZoneType(value: unknown): value is ZoneType {
    return value === ZoneType.Red || value === ZoneType.Preferential;
}
