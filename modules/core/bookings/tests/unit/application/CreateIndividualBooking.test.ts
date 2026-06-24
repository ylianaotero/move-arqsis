import { beforeEach, describe, expect, it } from 'vitest';

import {
    CreateIndividualBooking,
    type CreateIndividualBookingInput,
} from '../../../src/application/CreateIndividualBooking';
import { BookingStatus } from '../../../src/domain/Booking';
import { BookingValidationError } from '../../../src/domain/errors';
import { InMemoryOperatorNotifier } from '../../../src/infrastructure/InMemoryOperatorNotifier';
import { InMemoryBookingRepository } from '../../../src/infrastructure/InMemoryBookingRepository';
import { createFakeClock } from '../../doubles/fakeClock';
import { createFailingClassifier, createStubClassifier } from '../../doubles/stubClassifier';
import { QuoteBooking } from '../../../src/application/QuoteBooking';
import { CENTRO, POCITOS } from '../../fixtures/geoLocations';

const NOW = new Date('2026-01-01T12:00:00Z');
const FUTURE_DATE = new Date('2026-06-01T12:00:00Z');
const PAST_DATE = new Date('2025-06-01T12:00:00Z');

let repository: InMemoryBookingRepository;
let operatorNotifier: InMemoryOperatorNotifier;
let sequence: number;
const eventPublisher = { publish: async () => {} };
const categorySnapshotProvider = {
    snapshotsForCategoryIds: async (categoryIds: readonly string[]) =>
        categoryIds.map((categoryId) => ({
            categoryId,
            requiresRefrigeration: false,
            allowedVehicleTypes: [] as string[],
            generatesAlerts: false,
        })),
};

function build(classifier = createStubClassifier({ 'a monitor': '56' })): CreateIndividualBooking {
    return new CreateIndividualBooking({
        clock: createFakeClock(NOW),
        idGenerator: { next: () => `booking-${++sequence}` },
        classifier,
        repository,
        operatorNotifier,
        eventPublisher,
        categorySnapshotProvider,
        quoteBooking: new QuoteBooking({
            repository,
            surchargeResolver: { maxSurchargePercentForCategoryIds: async () => 0 },
        }),
    });
}

function input(overrides: Partial<CreateIndividualBookingInput> = {}): CreateIndividualBookingInput {
    return {
        customerId: 'cust-1',
        origin: CENTRO,
        destination: POCITOS,
        date: FUTURE_DATE,
        goods: [{ description: 'a monitor' }],
        ...overrides,
    };
}

beforeEach(() => {
    repository = new InMemoryBookingRepository();
    operatorNotifier = new InMemoryOperatorNotifier();
    sequence = 0;
});

describe('CreateIndividualBooking', () => {
    it('classifies the goods and leaves the booking ready for payment', async () => {
        const booking = await build().execute(input());

        expect(booking.status).toBe(BookingStatus.ReadyForPayment);
        expect(booking.inferredCategoryId).toBe('56');
        expect(booking.goods[0]?.categoryId).toBe('56');
        expect(booking.cost).toBeGreaterThan(0);
        expect(operatorNotifier.pending).toHaveLength(0);
        await expect(repository.findById(booking.id)).resolves.toMatchObject({
            status: BookingStatus.ReadyForPayment,
            inferredCategoryId: '56',
        });
    });

    it('uses the first inferred category as the booking category when there are several categories', async () => {
        const classifier = createStubClassifier({ 'a monitor': '56', 'a couch': '166' });
        const booking = await build(classifier).execute(
            input({ goods: [{ description: 'a monitor' }, { description: 'a couch' }] })
        );

        expect(booking.status).toBe(BookingStatus.ReadyForPayment);
        expect(booking.inferredCategoryId).toBe('56');
        expect(booking.goods.map((good) => good.categoryId)).toEqual(['56', '166']);
    });

    it('escalates to the Operator (F19) when a good cannot be classified', async () => {
        const classifier = createStubClassifier({ 'a monitor': '56', 'something odd': null });
        const booking = await build(classifier).execute(
            input({ goods: [{ description: 'a monitor' }, { description: 'something odd' }] })
        );

        expect(booking.status).toBe(BookingStatus.RequiresManualClassification);
        expect(booking.inferredCategoryId).toBeNull();
        expect(operatorNotifier.pending).toHaveLength(1);
        expect(operatorNotifier.pending[0]?.bookingId).toBe(booking.id);
    });

    it('on a classifier failure, escalates to the Operator in degraded mode (R7)', async () => {
        const booking = await build(createFailingClassifier()).execute(input());

        expect(booking.status).toBe(BookingStatus.RequiresManualClassification);
        expect(booking.inferredCategoryId).toBeNull();
        expect(booking.goods[0]?.categoryId).toBeNull();
        expect(operatorNotifier.pending).toHaveLength(1);
    });

    it('rejects a booking with a non-future date', async () => {
        await expect(build().execute(input({ date: PAST_DATE }))).rejects.toBeInstanceOf(
            BookingValidationError
        );
    });

    it('rejects a booking with no goods', async () => {
        await expect(build().execute(input({ goods: [] }))).rejects.toBeInstanceOf(
            BookingValidationError
        );
    });

    it('rejects a booking with a good without a description', async () => {
        await expect(
            build().execute(input({ goods: [{ description: '   ' }] }))
        ).rejects.toBeInstanceOf(BookingValidationError);
    });

    it('rejects a booking when origin and destination are the same location', async () => {
        await expect(
            build().execute(input({ origin: CENTRO, destination: CENTRO }))
        ).rejects.toMatchObject({
            errors: expect.arrayContaining(['Origin and destination must be different locations.']),
        });
    });

    it('accumulates several validation errors', async () => {
        try {
            await build().execute(
                input({
                    origin: { latitude: 200, longitude: 0 },
                    date: PAST_DATE,
                    goods: [],
                })
            );
            expect.unreachable('should have thrown BookingValidationError');
        } catch (err) {
            expect(err).toBeInstanceOf(BookingValidationError);
            expect((err as BookingValidationError).errors.length).toBeGreaterThanOrEqual(3);
        }
    });

    it('reports a booking as using its resolved categories (F8 guard source)', async () => {
        await build(createStubClassifier({ 'a monitor': '56', 'a couch': '166' })).execute(
            input({ goods: [{ description: 'a monitor' }, { description: 'a couch' }] })
        );

        await expect(repository.hasBookingUsingCategory('56')).resolves.toBe(true);
        await expect(repository.hasBookingUsingCategory('166')).resolves.toBe(true);
        await expect(repository.hasBookingUsingCategory('999')).resolves.toBe(false);
    });
});
