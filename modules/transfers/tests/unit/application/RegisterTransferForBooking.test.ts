import type { BookingCreatedPayload } from '@move/shared/domain';
import { describe, expect, it } from 'vitest';

import { RegisterTransferForBooking } from '../../../src/application/RegisterTransferForBooking';
import { TransferStatus } from '../../../src/domain/Transfer';
import { InMemoryTransferRepository } from '../../../src/infrastructure/InMemoryTransferRepository';

function buildUseCase() {
    const repository = new InMemoryTransferRepository();
    let counter = 0;
    const useCase = new RegisterTransferForBooking({
        repository,
        idGenerator: { next: () => `transfer-${++counter}` },
        clock: { now: () => new Date('2026-01-01T00:00:00Z') },
    });
    return { repository, useCase };
}

const payload: BookingCreatedPayload = {
    bookingId: 'booking-1',
    customerId: 'customer-1',
    companyId: null,
    categories: [
        {
            categoryId: '1',
            requiresRefrigeration: false,
            allowedVehicleTypes: [],
            generatesAlerts: false,
        },
    ],
    date: '2026-06-15T14:00:00.000Z',
    origin: { label: 'Centro', latitude: -34.9058944, longitude: -56.1913092 },
    destination: { label: 'Pocitos', latitude: -34.923056, longitude: -56.159444 },
    goods: [{ description: 'monitor', size: 50, categoryId: '1' }],
};

describe('RegisterTransferForBooking', () => {
    it('opens a requested transfer for the booking with snapshot', async () => {
        const { repository, useCase } = buildUseCase();

        const transfer = await useCase.fromBooking(payload);

        expect(transfer.bookingId).toBe('booking-1');
        expect(transfer.customerId).toBe('customer-1');
        expect(transfer.status).toBe(TransferStatus.Requested);
        expect(transfer.scheduledAt.toISOString()).toBe(payload.date);
        expect(transfer.origin).toBe('Centro');
        expect(transfer.originLatitude).toBe(-34.9058944);
        expect(transfer.originLongitude).toBe(-56.1913092);
        expect(transfer.destination).toBe('Pocitos');
        expect(transfer.destinationLatitude).toBe(-34.923056);
        expect(transfer.destinationLongitude).toBe(-56.159444);
        expect(transfer.goods).toEqual(payload.goods);
        expect(transfer.generatesAlerts).toBe(false);
        expect(await repository.list()).toHaveLength(1);
    });

    it('is idempotent on bookingId (tolerates broker redelivery)', async () => {
        const { repository, useCase } = buildUseCase();

        const first = await useCase.fromBooking(payload);
        const second = await useCase.fromBooking(payload);

        expect(second.id).toBe(first.id);
        expect(await repository.list()).toHaveLength(1);
    });

    it('derives generatesAlerts from category snapshots', async () => {
        const { useCase } = buildUseCase();

        const transfer = await useCase.fromBooking({
            ...payload,
            categories: [
                {
                    categoryId: '1',
                    requiresRefrigeration: false,
                    allowedVehicleTypes: [],
                    generatesAlerts: true,
                },
            ],
        });

        expect(transfer.generatesAlerts).toBe(true);
    });
});
