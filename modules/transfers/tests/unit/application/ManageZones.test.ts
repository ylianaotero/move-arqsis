import { beforeEach, describe, expect, it } from 'vitest';

import { InMemoryZoneRepository, ManageZones } from '../../../src';
import { ZoneType } from '../../../src/domain/Zone';
import {
    boundaryVerticesToGeoJsonPolygon,
    geoJsonPolygonToBoundaryVertices,
    validateBoundaryVertices,
    validateGeoJsonPolygon,
} from '../../../src/domain/zoneBoundary';
import { TransfersNotFoundError, TransfersValidationError } from '../../../src/domain/errors';
import { createFakeClock } from '../../doubles/fakeClock';
import { noopEventPublisher } from '../../doubles/noopEventPublisher';
import { VALID_BOUNDARY_VERTICES, VALID_POLYGON } from '../../shared/zoneFixtures';

const NOW = new Date('2026-01-01T12:00:00Z');

const validInput = {
    name: '  Zona roja centro  ',
    type: ZoneType.Red,
    boundaryVertices: VALID_BOUNDARY_VERTICES,
};

let repository: InMemoryZoneRepository;
let sequence: number;
let useCase: ManageZones;

beforeEach(() => {
    repository = new InMemoryZoneRepository();
    sequence = 0;
    useCase = new ManageZones({
        clock: createFakeClock(NOW),
        idGenerator: { next: () => `zone-${++sequence}` },
        zoneRepository: repository,
        eventPublisher: noopEventPublisher,
    });
});

describe('ManageZones', () => {
    it('creates a zone with generated id, trimmed name and GeoJSON polygon', async () => {
        const zone = await useCase.create(validInput);

        expect(zone).toEqual({
            id: 'zone-1',
            name: 'Zona roja centro',
            type: ZoneType.Red,
            polygon: VALID_POLYGON,
            createdAt: NOW,
            updatedAt: NOW,
        });
        await expect(repository.findById('zone-1')).resolves.toEqual(zone);
    });

    it('lists every persisted zone', async () => {
        await useCase.create(validInput);
        await useCase.create({
            name: 'Zona preferente puerto',
            type: ZoneType.Preferential,
            boundaryVertices: VALID_BOUNDARY_VERTICES,
        });

        const zones = await useCase.list();

        expect(zones).toHaveLength(2);
        expect(zones.map((zone) => zone.name)).toEqual([
            'Zona roja centro',
            'Zona preferente puerto',
        ]);
    });

    it('returns a zone by id', async () => {
        const created = await useCase.create(validInput);

        await expect(useCase.get(created.id)).resolves.toMatchObject({
            id: created.id,
            name: 'Zona roja centro',
        });
    });

    it('updates name, type and boundary', async () => {
        const created = await useCase.create(validInput);
        const updatedVertices = [
            { longitude: -56.2, latitude: -34.91 },
            { longitude: -56.21, latitude: -34.91 },
            { longitude: -56.21, latitude: -34.9 },
            { longitude: -56.2, latitude: -34.9 },
        ];
        const updatedPolygon = boundaryVerticesToGeoJsonPolygon(updatedVertices);

        const updated = await useCase.update({
            zoneId: created.id,
            name: 'Zona preferente puerto',
            type: ZoneType.Preferential,
            boundaryVertices: updatedVertices,
        });

        expect(updated).toMatchObject({
            id: created.id,
            name: 'Zona preferente puerto',
            type: ZoneType.Preferential,
            polygon: updatedPolygon,
            createdAt: NOW,
        });
        expect(updated.updatedAt.getTime()).toBeGreaterThanOrEqual(NOW.getTime());
    });

    it('deletes an existing zone', async () => {
        const created = await useCase.create(validInput);

        await useCase.delete(created.id);

        await expect(repository.findById(created.id)).resolves.toBeNull();
    });

    it('rejects create when required fields are missing or invalid', async () => {
        await expect(
            useCase.create({ ...validInput, name: '   ' })
        ).rejects.toBeInstanceOf(TransfersValidationError);

        await expect(
            useCase.create({ ...validInput, type: 'invalid' as ZoneType })
        ).rejects.toBeInstanceOf(TransfersValidationError);

        await expect(
            useCase.create({ ...validInput, boundaryVertices: [] })
        ).rejects.toBeInstanceOf(TransfersValidationError);
    });

    it('closes the boundary automatically when storing GeoJSON', async () => {
        const zone = await useCase.create(validInput);

        expect(zone.polygon.coordinates[0]?.[0]).toEqual([-56.18, -34.9]);
        expect(zone.polygon.coordinates[0]?.at(-1)).toEqual([-56.18, -34.9]);
    });

    it('throws not found when getting or deleting a missing zone', async () => {
        await expect(useCase.get('missing')).rejects.toBeInstanceOf(TransfersNotFoundError);
        await expect(useCase.delete('missing')).rejects.toBeInstanceOf(TransfersNotFoundError);
    });
});

describe('zoneBoundary conversion', () => {
    it('converts boundary vertices to a closed GeoJSON polygon', () => {
        const polygon = boundaryVerticesToGeoJsonPolygon(VALID_BOUNDARY_VERTICES);

        expect(validateGeoJsonPolygon(polygon)).toEqual([]);
        expect(polygon.coordinates[0]).toHaveLength(5);
        expect(polygon.coordinates[0]?.[0]).toEqual([-56.18, -34.9]);
        expect(polygon.coordinates[0]?.[4]).toEqual([-56.18, -34.9]);
    });

    it('converts stored GeoJSON back to open boundary vertices', () => {
        expect(geoJsonPolygonToBoundaryVertices(VALID_POLYGON)).toEqual(VALID_BOUNDARY_VERTICES);
    });

    it('validates boundary vertices structure', () => {
        expect(validateBoundaryVertices(VALID_BOUNDARY_VERTICES)).toEqual([]);
        expect(validateBoundaryVertices([{ longitude: 1, latitude: 2 }])).toContain(
            'boundaryVertices must contain at least three points.'
        );
    });
});
