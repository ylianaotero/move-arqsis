import type { Clock, EventPublisher, IdGenerator } from '@move/shared/application';
import { TRANSFER_VEHICLE_UPSERTED } from '@move/shared/domain';

import type { Vehicle } from '../domain/Vehicle';
import { TransfersConflictError, TransfersNotFoundError, TransfersValidationError } from '../domain/errors';
import type { VehicleRepository } from './ports/VehicleRepository';

export interface ManageVehiclesDeps {
    clock: Clock;
    idGenerator: IdGenerator;
    vehicleRepository: VehicleRepository;
    eventPublisher: EventPublisher;
}

export interface CreateVehicleInput {
    licensePlate: string;
    type: string;
    capacity: number;
    available: boolean;
    gpsDeviceId: string;
    customCharacteristics?: Record<string, string>;
}

export interface UpdateVehicleInput extends CreateVehicleInput {
    vehicleId: string;
}

/**
 * F10: admin CRUD for vehicles (capacity, availability, GPS association).
 * Lives in transfers because vehicles are operational resources for traslados.
 */
export class ManageVehicles {
    constructor(private readonly deps: ManageVehiclesDeps) {}

    list(): Promise<Vehicle[]> {
        return this.deps.vehicleRepository.list();
    }

    async get(vehicleId: string): Promise<Vehicle> {
        this.validateId(vehicleId, 'vehicleId');
        const vehicle = await this.deps.vehicleRepository.findById(vehicleId.trim());
        if (!vehicle) {
            throw new TransfersNotFoundError('Vehicle does not exist.');
        }
        return vehicle;
    }

    async create(input: CreateVehicleInput): Promise<Vehicle> {
        this.validateVehicleInput(input);
        const licensePlate = normalizeLicensePlate(input.licensePlate);
        const gpsDeviceId = input.gpsDeviceId.trim();

        await this.assertUniqueLicensePlate(licensePlate);
        await this.assertUniqueGpsDeviceId(gpsDeviceId);

        const now = this.deps.clock.now();
        const vehicle: Vehicle = {
            id: this.deps.idGenerator.next(),
            licensePlate,
            type: input.type.trim(),
            capacity: input.capacity,
            available: input.available,
            gpsDeviceId,
            customCharacteristics: normalizeCustomCharacteristics(input.customCharacteristics),
            createdAt: now,
            updatedAt: now,
        };

        await this.deps.vehicleRepository.save(vehicle);
        await this.publishVehicleUpserted(vehicle);
        return vehicle;
    }

    async update(input: UpdateVehicleInput): Promise<Vehicle> {
        this.validateId(input.vehicleId, 'vehicleId');
        this.validateVehicleInput(input);

        const vehicle = await this.get(input.vehicleId.trim());
        const licensePlate = normalizeLicensePlate(input.licensePlate);
        const gpsDeviceId = input.gpsDeviceId.trim();

        await this.assertUniqueLicensePlate(licensePlate, vehicle.id);
        await this.assertUniqueGpsDeviceId(gpsDeviceId, vehicle.id);

        vehicle.licensePlate = licensePlate;
        vehicle.type = input.type.trim();
        vehicle.capacity = input.capacity;
        vehicle.available = input.available;
        vehicle.gpsDeviceId = gpsDeviceId;
        vehicle.customCharacteristics = normalizeCustomCharacteristics(input.customCharacteristics);
        vehicle.updatedAt = this.deps.clock.now();

        await this.deps.vehicleRepository.save(vehicle);
        await this.publishVehicleUpserted(vehicle);
        return vehicle;
    }

    async delete(vehicleId: string): Promise<void> {
        this.validateId(vehicleId, 'vehicleId');
        const deleted = await this.deps.vehicleRepository.delete(vehicleId.trim());
        if (!deleted) {
            throw new TransfersNotFoundError('Vehicle does not exist.');
        }
    }

    private validateVehicleInput(input: CreateVehicleInput): void {
        const errors: string[] = [];

        if (!input.licensePlate?.trim()) {
            errors.push('licensePlate is required.');
        }
        if (!input.type?.trim()) {
            errors.push('type is required.');
        }
        if (typeof input.capacity !== 'number' || !Number.isFinite(input.capacity) || input.capacity <= 0) {
            errors.push('capacity must be a positive number.');
        }
        if (typeof input.available !== 'boolean') {
            errors.push('available must be a boolean.');
        }
        if (!input.gpsDeviceId?.trim()) {
            errors.push('gpsDeviceId is required.');
        }
        if (input.customCharacteristics !== undefined && !isPlainStringRecord(input.customCharacteristics)) {
            errors.push('customCharacteristics must be an object with string values.');
        }

        if (errors.length > 0) {
            throw new TransfersValidationError(errors);
        }
    }

    private async assertUniqueLicensePlate(licensePlate: string, excludeVehicleId?: string): Promise<void> {
        const existing = await this.deps.vehicleRepository.findByLicensePlate(licensePlate);
        if (existing && existing.id !== excludeVehicleId) {
            throw new TransfersConflictError('License plate is already registered.');
        }
    }

    private async assertUniqueGpsDeviceId(gpsDeviceId: string, excludeVehicleId?: string): Promise<void> {
        const existing = await this.deps.vehicleRepository.findByGpsDeviceId(gpsDeviceId);
        if (existing && existing.id !== excludeVehicleId) {
            throw new TransfersConflictError('GPS device is already associated with another vehicle.');
        }
    }

    private validateId(id: string, fieldName: string): void {
        if (!id?.trim()) {
            throw new TransfersValidationError([`${fieldName} is required.`]);
        }
    }

    private async publishVehicleUpserted(vehicle: Vehicle): Promise<void> {
        try {
            await this.deps.eventPublisher.publish({
                topic: TRANSFER_VEHICLE_UPSERTED,
                payload: {
                    vehicleId: vehicle.id,
                    gpsDeviceId: vehicle.gpsDeviceId,
                },
                occurredAt: vehicle.updatedAt,
            });
        } catch (error) {
            console.error('[transfers] failed to publish transfers.vehicle.upserted', error);
        }
    }
}

function normalizeLicensePlate(licensePlate: string): string {
    return licensePlate.trim().toUpperCase();
}

function normalizeCustomCharacteristics(
    value: Record<string, string> | undefined
): Record<string, string> {
    return value ?? {};
}

function isPlainStringRecord(value: unknown): value is Record<string, string> {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
        return false;
    }
    return Object.values(value).every((entry) => typeof entry === 'string');
}
