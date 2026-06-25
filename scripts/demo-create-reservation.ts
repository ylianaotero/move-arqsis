/**
 * End-to-end demo of F4.1 (Individual Customer role - Create booking).
 *
 * Uses the real composition root in @move/core (createBookingsModule), which loads the MOVE
 * catalog from the CSV and builds a classifier per use case (Pipes & Filters + Strategy from
 * @move/filters). Each use case resolves its own env var
 * (MOVE_INDIVIDUAL_CLASSIFICATION_STRATEGY). F4.2 (empresa) usa solo bienes preregistrados.
 *
 * To keep the example deterministic and offline, a bounded subset of the catalog is injected and
 * the keyword heuristic strategy is forced for individual bookings (no external services).
 *
 * Usage (from the monorepo root, requires a previous build of the packages):
 *   npm run build
 *   npx tsx scripts/demo-create-reservation.ts
 */

import { createBookingsModule } from '../modules/core/src/index';
import {
    InMemoryOperatorNotifier,
    type PreRegisteredGoodsProvider,
} from '../modules/core/bookings/src/index';
import { loadMoveCategoriesFromCsv } from '../packages/shared/infrastructure/index';

const catalog = loadMoveCategoriesFromCsv();
const demoIds = ['56', '166', '110']; // Computer Monitors, Furniture, Men's Clothing
const demoCategories = catalog.filter((category) => demoIds.includes(category.id));

const FUTURE_DATE = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
const preRegisteredGoods: PreRegisteredGoodsProvider = {
    findById: async () => null,
};

async function main(): Promise<void> {
    const operatorNotifier = new InMemoryOperatorNotifier();
    const { createIndividualBooking, individualStrategyId } = await createBookingsModule({
        categories: demoCategories,
        individualStrategyId: 'keyword',
        preRegisteredGoods,
        operatorNotifier,
    });

    console.log(`\nMOVE categories loaded from CSV: ${catalog.length}`);
    console.log(`Subset used in the demo: ${demoCategories.map((c) => `${c.id}:${c.nameEs}`).join(', ')}`);
    console.log(`Individual booking classification strategy (F4.1): ${individualStrategyId}`);

    console.log('\n=== Case 1: all goods are classified -> READY_FOR_PAYMENT ===');
    const b1 = await createIndividualBooking.execute({
        customerId: 'individual-1',
        origin: 'Centro',
        destination: 'Pocitos',
        date: FUTURE_DATE,
        goods: [{ description: 'dos monitores y una computadora' }, { description: 'muebles para el living' }],
    });
    console.log(`  booking ${b1.id} -> status: ${b1.status}`);
    console.log(`  inferred booking category: ${b1.inferredCategoryId}`);
    for (const good of b1.goods) {
        console.log(`    "${good.description}" -> ${good.categoryId}`);
    }

    console.log('\n=== Case 2: a good is not recognized -> REQUIRES_MANUAL_CLASSIFICATION + Operator notice (F19) ===');
    const b2 = await createIndividualBooking.execute({
        customerId: 'individual-2',
        origin: 'Tres Cruces',
        destination: 'Puerto',
        date: FUTURE_DATE,
        goods: [{ description: 'ropa de hombre' }, { description: 'una reliquia familiar muy peculiar' }],
    });
    console.log(`  booking ${b2.id} -> status: ${b2.status}`);
    console.log(`  inferred booking category: ${b2.inferredCategoryId ?? '(pending)'}`);
    for (const good of b2.goods) {
        console.log(`    "${good.description}" -> ${good.categoryId ?? '(null -> Operator)'}`);
    }

    console.log('\n=== Case 3: past-date validation ===');
    try {
        await createIndividualBooking.execute({
            customerId: 'individual-3',
            origin: 'Centro',
            destination: 'Malvín',
            date: new Date('2020-01-01T00:00:00Z'),
            goods: [{ description: 'dos monitores' }],
        });
    } catch (err) {
        console.log(`  rejected: ${(err as Error).message}`);
    }

    console.log(`\nNotifications enqueued for the Operator: ${operatorNotifier.pending.length}`);
    for (const n of operatorNotifier.pending) {
        console.log(`  - booking ${n.bookingId} (received ${n.receivedAt.toISOString()})`);
    }
    console.log('\nDone.\n');
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
