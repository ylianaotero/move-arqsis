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
     * Receives the effective catalog so overrides stay wired to the same repository and used
     * category marker.
     */
    bookingsModule?: (catalogModule: CatalogModule) => BookingsModule | Promise<BookingsModule>;
}

export interface CoreModule {
    bookings: BookingsModule;
    catalog: CatalogModule;
}

/**
 * Composition root of the core service: bookings + catalog deployed as one process (ADR 002).
 * The modules remain separated internally, but this is the unit we expose and run.
 */
export async function createCoreModule(options: CreateCoreModuleOptions = {}): Promise<CoreModule> {
    const catalogModule = options.catalogModule ?? createCatalogModule();

    const bookingsModule = options.bookingsModule
        ? await options.bookingsModule(catalogModule)
        : await createBookingsModule({
              preRegisteredGoods: createPreRegisteredGoodsProvider(
                  catalogModule.companyPreRegistrationRepository
              ),
              usedCategoryMarker: catalogModule.usedCategoryMarker,
          });

    return {
        bookings: bookingsModule,
        catalog: catalogModule,
    };
}
