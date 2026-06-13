import type { EventBus, EventPublisher } from '@move/shared/application';
import { BOOKING_CREATED } from '@move/shared/domain';
import { InMemoryEventBus } from '@move/shared/infrastructure';
import {
    createBookingsModule,
    createCatalogModule,
    createPreRegisteredGoodsProvider,
    type BookingsModule,
    type CatalogModule,
} from '@move/api';

export interface CreateCoreModuleOptions {
    catalogModule?: CatalogModule;
    /**
     * Receives the effective catalog and the shared event publisher so the override stays wired to
     * the same repository and keeps feeding the catalog projection through the bus.
     */
    bookingsModule?: (
        catalogModule: CatalogModule,
        eventPublisher: EventPublisher
    ) => BookingsModule | Promise<BookingsModule>;
    /** Event bus adapter used inside the core service; replaceable by a broker adapter later. */
    eventBus?: EventBus;
}

export interface CoreModule {
    bookings: BookingsModule;
    catalog: CatalogModule;
    eventBus: EventBus;
}

/**
 * Composition root of the core service: bookings + catalog deployed as one process (ADR 002).
 * The modules remain separated internally, but this is the unit we expose and run.
 */
export async function createCoreModule(options: CreateCoreModuleOptions = {}): Promise<CoreModule> {
    const eventBus = options.eventBus ?? new InMemoryEventBus();
    const catalogModule = options.catalogModule ?? createCatalogModule();

    // Catalog tracks used categories from booking events, without depending on bookings internals.
    eventBus.subscribe(BOOKING_CREATED, catalogModule.onBookingCreated);

    const bookingsModule = options.bookingsModule
        ? await options.bookingsModule(catalogModule, eventBus)
        : await createBookingsModule({
              preRegisteredGoods: createPreRegisteredGoodsProvider(
                  catalogModule.companyPreRegistrationRepository
              ),
              eventPublisher: eventBus,
          });

    return {
        bookings: bookingsModule,
        catalog: catalogModule,
        eventBus,
    };
}
