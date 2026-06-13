import { InMemoryBookingRepository } from '@move/bookings';

import { createBookingsModule, type BookingsModule } from './bookingsModule';
import { createCatalogModule, type CatalogModule } from './catalogModule';
import { createPreRegisteredGoodsProvider } from './preRegisteredGoodsProvider';
import { createBookingRuleUsageChecker } from './bookingRuleUsageChecker';

export interface CreateCoreModuleOptions {
    catalogModule?: CatalogModule;
    /** Receives the effective catalog so overrides stay wired to the same module instance. */
    bookingsModule?: (catalogModule: CatalogModule) => BookingsModule | Promise<BookingsModule>;
}

export interface CoreModule {
    bookings: BookingsModule;
    catalog: CatalogModule;
}

/**
 * Composition root of the core service: bookings + catalog deployed as one process (ADR 002).
 * The modules stay separated internally; both share a single booking repository so catalog's F8
 * guard can check usage by querying bookings directly. Build order avoids any cycle:
 * repository -> catalog (queries it) -> bookings (owns it + uses catalog's pre-registration).
 */
export async function createCoreModule(options: CreateCoreModuleOptions = {}): Promise<CoreModule> {
    const bookingRepository = new InMemoryBookingRepository();

    const catalogModule =
        options.catalogModule ??
        createCatalogModule({ ruleUsageChecker: createBookingRuleUsageChecker(bookingRepository) });

    const bookingsModule = options.bookingsModule
        ? await options.bookingsModule(catalogModule)
        : await createBookingsModule({
              repository: bookingRepository,
              preRegisteredGoods: createPreRegisteredGoodsProvider(
                  catalogModule.companyPreRegistrationRepository
              ),
          });

    return {
        bookings: bookingsModule,
        catalog: catalogModule,
    };
}
