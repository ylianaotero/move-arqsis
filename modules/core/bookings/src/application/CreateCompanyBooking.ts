import { createGood, createPreClassifiedGood, type Good } from '../domain/Good';
import { BookingValidationError } from '../domain/errors';
import {
    BookingStatus,
    allGoodsClassified,
    inferBookingCategoryFromGoods,
    type Booking,
} from '../domain/Booking';
import type { Clock, IdGenerator } from '@move/shared/application';

import { usedCategoryIds } from './usedCategoryIds';
import type { BookingRepository } from './ports/BookingRepository';
import type { UsedCategoryMarker } from './ports/UsedCategoryMarker';
import type { GoodsClassifier } from './ports/GoodsClassifier';
import type { OperatorNotifier } from './ports/OperatorNotifier';
import type { PreRegisteredGoodsProvider } from './ports/PreRegisteredGoodsProvider';

/**
 * A good in a company booking can be provided in two mutually exclusive ways:
 *  - referencing a pre-registered good (F3) via `goodId`: description/category/value/size are loaded
 *    from the catalog and no classification runs;
 *  - typing the good directly in the booking: only its description (plus optional value/size) is
 *    entered and the system classifies it through the same pipeline as an individual booking. The
 *    company never picks the category by hand.
 */
export type CompanyBookingGoodInput = PreRegisteredCompanyBookingGoodInput | TypedCompanyBookingGoodInput;

export interface PreRegisteredCompanyBookingGoodInput {
    goodId: string;
    description?: never;
    value?: never;
    size?: never;
}

export interface TypedCompanyBookingGoodInput {
    goodId?: never;
    description: string;
    value?: number;
    size?: number;
}

export interface CreateCompanyBookingInput {
    customerId: string;
    companyId: string;
    goods: CompanyBookingGoodInput[];
    date: Date;
    origin: string;
    destination: string;
}

export interface CreateCompanyBookingDeps {
    clock: Clock;
    idGenerator: IdGenerator;
    preRegisteredGoods: PreRegisteredGoodsProvider;
    classifier: GoodsClassifier;
    repository: BookingRepository;
    operatorNotifier: OperatorNotifier;
    usedCategoryMarker: UsedCategoryMarker;
}

/**
 * Use case F4.2 (Company Customer role - Create booking).
 *
 * A company booking can mix pre-registered goods (F3) and goods typed on the spot. Pre-registered
 * goods already carry their MOVE category, so they skip classification. Typed goods only carry a
 * description and are classified through the same pipeline as an individual booking; if any good
 * cannot be classified, the booking is escalated to the Operator just like F4.1.
 *
 * Ownership rule: every referenced pre-registered good must belong to the booking's company.
 * TODO: validate that the requesting user belongs to that company (requires authentication).
 */
export class CreateCompanyBooking {
    constructor(private readonly deps: CreateCompanyBookingDeps) {}

    async execute(input: CreateCompanyBookingInput): Promise<Booking> {
        this.validate(input);

        const companyId = input.companyId.trim();
        const goods = await Promise.all(
            input.goods.map((item, index) => this.resolveGood(companyId, item, index))
        );

        const booking: Booking = {
            id: this.deps.idGenerator.next(),
            customerId: input.customerId,
            companyId,
            origin: input.origin.trim(),
            destination: input.destination.trim(),
            date: input.date,
            inferredCategoryId: null,
            goods,
            status: BookingStatus.PendingClassification,
            createdAt: this.deps.clock.now(),
        };
        await this.deps.repository.save(booking);

        for (const good of booking.goods) {
            if (good.categoryId === null) {
                good.categoryId = await this.classifyGood(good);
            }
        }

        if (allGoodsClassified(booking)) {
            booking.inferredCategoryId = inferBookingCategoryFromGoods(booking.goods);
            booking.status = BookingStatus.ReadyForPayment;
            await this.deps.repository.save(booking);
        } else {
            booking.inferredCategoryId = null;
            booking.status = BookingStatus.RequiresManualClassification;
            await this.deps.repository.save(booking);
            await this.deps.operatorNotifier.notifyUnclassifiedBooking(booking);
        }

        await this.deps.usedCategoryMarker.markCategoriesUsed(usedCategoryIds(booking));

        return booking;
    }

    private async resolveGood(
        companyId: string,
        item: CompanyBookingGoodInput,
        index: number
    ): Promise<Good> {
        if (isPreRegisteredGoodInput(item)) {
            if (hasTypedGoodFields(item)) {
                throw new BookingValidationError([
                    `goods[${index}] must provide either goodId or its own description, not both.`,
                ]);
            }
            return this.resolvePreRegisteredGood(companyId, item.goodId.trim());
        }
        return this.buildTypedGood(item, index);
    }

    private async resolvePreRegisteredGood(companyId: string, goodId: string): Promise<Good> {
        const preRegistered = await this.deps.preRegisteredGoods.findById(companyId, goodId);
        if (!preRegistered) {
            throw new BookingValidationError([
                `Pre-registered good "${goodId}" does not exist for company "${companyId}".`,
            ]);
        }
        if (preRegistered.companyId !== companyId) {
            throw new BookingValidationError([
                `Pre-registered good "${goodId}" does not belong to company "${companyId}".`,
            ]);
        }
        return createPreClassifiedGood({
            description: preRegistered.description,
            categoryId: preRegistered.categoryId,
            value: preRegistered.value ?? undefined,
            size: preRegistered.size ?? undefined,
        });
    }

    private buildTypedGood(item: TypedCompanyBookingGoodInput, index: number): Good {
        if (!item.description?.trim()) {
            throw new BookingValidationError([`goods[${index}].description is required.`]);
        }
        return createGood({
            description: item.description.trim(),
            value: item.value,
            size: item.size,
        });
    }

    private async classifyGood(good: Good): Promise<string | null> {
        try {
            const result = await this.deps.classifier.classify(good.description);
            return result.categoryId;
        } catch {
            return null;
        }
    }

    private validate(input: CreateCompanyBookingInput): void {
        const errors: string[] = [];

        if (!input.customerId?.trim()) {
            errors.push('customerId is required.');
        }
        if (!input.companyId?.trim()) {
            errors.push('companyId is required.');
        }
        if (!input.origin?.trim()) {
            errors.push('Origin is required.');
        }
        if (!input.destination?.trim()) {
            errors.push('Destination is required.');
        }

        if (!(input.date instanceof Date) || Number.isNaN(input.date.getTime())) {
            errors.push('The date is not valid.');
        } else if (input.date.getTime() <= this.deps.clock.now().getTime()) {
            errors.push('The date must be in the future.');
        }

        if (!Array.isArray(input.goods) || input.goods.length === 0) {
            errors.push('At least one good to transport is required.');
        }

        if (errors.length > 0) {
            throw new BookingValidationError(errors);
        }
    }
}

function isPreRegisteredGoodInput(
    item: CompanyBookingGoodInput
): item is PreRegisteredCompanyBookingGoodInput {
    return 'goodId' in item;
}

function hasTypedGoodFields(item: unknown): boolean {
    const candidate = item as Record<string, unknown>;
    return (
        candidate.description !== undefined ||
        candidate.value !== undefined ||
        candidate.size !== undefined
    );
}
