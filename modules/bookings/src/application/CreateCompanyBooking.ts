import { createPreClassifiedGood, type Good } from '../domain/Good';
import { BookingValidationError } from '../domain/errors';
import {
    BookingStatus,
    inferBookingCategoryFromGoods,
    type Booking,
} from '../domain/Booking';
import type { Clock, IdGenerator } from '@move/shared/application';

import type { BookingRepository } from './ports/BookingRepository';
import type { PreRegisteredGoodsProvider } from './ports/PreRegisteredGoodsProvider';

/**
 * A company booking good can be provided in two mutually exclusive ways:
 *  - by referencing a pre-registered good (F3) via `goodId`; description/category/value/size are
 *    loaded from the catalog;
 *  - as an ad-hoc good entered on the spot, with the category selected from MOVE's catalog.
 */
export type CompanyBookingGoodInput = PreRegisteredCompanyBookingGoodInput | AdHocCompanyBookingGoodInput;

export interface PreRegisteredCompanyBookingGoodInput {
    goodId: string;
    description?: never;
    categoryId?: never;
    value?: never;
    size?: never;
}

export interface AdHocCompanyBookingGoodInput {
    goodId?: never;
    description: string;
    categoryId: string;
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
    repository: BookingRepository;
    /** Validates that a category selected for an ad-hoc good exists in the MOVE catalog. */
    isValidCategoryId: (categoryId: string) => boolean;
}

/**
 * Use case F4.2 (Company Customer role - Create booking).
 *
 * A company booking can mix pre-registered goods (F3) and ad-hoc goods. In both cases the MOVE
 * category is known up front (preloaded or selected by the company), so no text classification runs
 * and the booking is left ready for payment immediately, keeping the flow fast (R1).
 *
 * Ownership rule: every referenced pre-registered good must belong to the booking's company.
 * Validating that the requesting user belongs to that company is out of scope until authentication
 * exists.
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
            inferredCategoryId: inferBookingCategoryFromGoods(goods),
            goods,
            status: BookingStatus.ReadyForPayment,
            createdAt: this.deps.clock.now(),
        };

        await this.deps.repository.save(booking);
        return booking;
    }

    private async resolveGood(
        companyId: string,
        item: CompanyBookingGoodInput,
        index: number
    ): Promise<Good> {
        if (isPreRegisteredGoodInput(item)) {
            if (hasAdHocGoodFields(item)) {
                throw new BookingValidationError([
                    `goods[${index}] must provide either goodId or ad-hoc details, not both.`,
                ]);
            }
            return this.resolvePreRegisteredGood(companyId, item.goodId.trim());
        }
        return this.buildAdHocGood(item, index);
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

    private buildAdHocGood(item: AdHocCompanyBookingGoodInput, index: number): Good {
        const errors: string[] = [];
        if (!item.description?.trim()) {
            errors.push(`goods[${index}].description is required for a non-pre-registered good.`);
        }
        if (!item.categoryId?.trim()) {
            errors.push(`goods[${index}].categoryId is required for a non-pre-registered good.`);
        } else if (!this.deps.isValidCategoryId(item.categoryId.trim())) {
            errors.push(`goods[${index}].categoryId does not exist in the MOVE catalog.`);
        }
        if (errors.length > 0) {
            throw new BookingValidationError(errors);
        }

        return createPreClassifiedGood({
            description: item.description!.trim(),
            categoryId: item.categoryId!.trim(),
            value: item.value,
            size: item.size,
        });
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

function hasAdHocGoodFields(item: unknown): boolean {
    const maybeGood = item as Record<string, unknown>;
    return (
        maybeGood.description !== undefined ||
        maybeGood.categoryId !== undefined ||
        maybeGood.value !== undefined ||
        maybeGood.size !== undefined
    );
}
