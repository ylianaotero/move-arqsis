/**
 * Prueba manual del pipeline [normalize → tokenize → classify].
 *
 * Las categorías MOVE se cargan dinámicamente desde el CSV del catálogo
 * (packages/shared/infrastructure/data/product-categories.csv) y alimentan a las tres
 * estrategias que compara el R10. La estrategia se elige con el flag --strategy o, si no se pasa,
 * de forma dinámica vía la variable de entorno MOVE_CLASSIFICATION_STRATEGY (default: keyword).
 *
 * Uso (desde la raíz del monorepo, con Ollama en http://127.0.0.1:11434 para llm):
 *   npx tsx scripts/demo-classification-pipeline.ts
 *   npx tsx scripts/demo-classification-pipeline.ts --strategy llm
 *   npx tsx scripts/demo-classification-pipeline.ts --strategy semantic
 *   MOVE_CLASSIFICATION_STRATEGY=keyword npx tsx scripts/demo-classification-pipeline.ts
 */

import { createClassificationPipeline, createTextProcessingData } from '../packages/filters/src/index';
import { loadMoveCategoriesFromCsv } from '../packages/shared/infrastructure/index';
import {
    buildClassificationStrategy,
    resolveClassificationStrategyId,
    type ClassificationStrategyId,
} from '../modules/api/src/index';

const SAMPLE_DESCRIPTIONS = [
    'Quiero trasladar un sillón de tres plazas y un monitor',
    'envío de medicamentos urgentes desde el hospital',
    'traslado de vidrio templado para obra',
];

function resolveStrategyId(): ClassificationStrategyId {
    const flag = process.argv.find((a) => a.startsWith('--strategy='))?.split('=')[1]
        ?? (process.argv.includes('--strategy') ? process.argv[process.argv.indexOf('--strategy') + 1] : undefined);
    if (flag) {
        return resolveClassificationStrategyId({ MOVE_CLASSIFICATION_STRATEGY: flag });
    }
    return resolveClassificationStrategyId();
}

async function main(): Promise<void> {
    const strategyId = resolveStrategyId();

    const categories = loadMoveCategoriesFromCsv();
    console.log(`\nCategorías MOVE cargadas del CSV: ${categories.length}`);
    console.log(`Estrategia: ${strategyId}\n`);

    const strategy = await buildClassificationStrategy(strategyId, categories);
    const pipeline = createClassificationPipeline(strategy);

    for (const description of SAMPLE_DESCRIPTIONS) {
        console.log('─'.repeat(60));
        console.log(`Descripción: "${description}"`);

        const result = await new Promise<Awaited<ReturnType<typeof createTextProcessingData>> & {
            classification?: { categoryId: string | null; strategyId: string };
            normalizedText?: string;
            tokens?: string[];
        }>((resolve, reject) => {
            pipeline.once('finalOutput', resolve);
            pipeline.once('errorInFilter', reject);
            void pipeline.processInput(createTextProcessingData(description));
        });

        console.log(`  normalized: ${result.normalizedText}`);
        console.log(`  tokens:     [${result.tokens?.join(', ') ?? ''}]`);
        console.log(
            `  categoría:  ${result.classification?.categoryId ?? '(null → operador)'} [${result.classification?.strategyId}]`
        );
    }

    console.log('\nListo.\n');
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
