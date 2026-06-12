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
        clock: { now: () => new Date('2026-01-01T00:00:00.000Z') },
    });
    return { repository, useCase };
}

const payload: BookingCreatedPayload = {
    bookingId: 'booking-1',
    customerId: 'customer-1',
    companyId: null,
    categoryIds: ['1'],
};

describe('RegisterTransferForBooking', () => {
    it('opens a requested transfer for the booking', async () => {
        const { repository, useCase } = buildUseCase();

        const transfer = await useCase.fromBooking(payload);

        expect(transfer.bookingId).toBe('booking-1');
        expect(transfer.customerId).toBe('customer-1');
        expect(transfer.status).toBe(TransferStatus.Requested);
        expect(await repository.list()).toHaveLength(1);
    });

    it('is idempotent on bookingId (tolerates broker redelivery)', async () => {
        const { repository, useCase } = buildUseCase();

        const first = await useCase.fromBooking(payload);
        const second = await useCase.fromBooking(payload);

        expect(second.id).toBe(first.id);
        expect(await repository.list()).toHaveLength(1);
    });
});
