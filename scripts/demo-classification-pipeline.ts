/**
 * Prueba manual del pipeline [normalize → tokenize → classify].
 *
 * Uso (desde la raíz del monorepo, con Ollama en http://127.0.0.1:11434):
 *   npx tsx scripts/demo-classification-pipeline.ts
 *   npx tsx scripts/demo-classification-pipeline.ts --strategy llm
 *   npx tsx scripts/demo-classification-pipeline.ts --strategy semantic
 *   npx tsx scripts/demo-classification-pipeline.ts --strategy keyword
 */

import {
    createClassificationPipeline,
    createTextProcessingData,
    KeywordHeuristicStrategy,
    LocalLlmClassificationStrategy,
    OllamaLlmProvider,
    SemanticSearchStrategy,
    TransformersEmbeddingProvider,
    type ClassificationStrategy,
} from '../packages/filters/src/index';

const MOVE_CATEGORIES = [
    {
        categoryId: 'electronics',
        label: 'electrónicos, monitor, laptop, computadora, teclado',
    },
    {
        categoryId: 'furniture',
        label: 'muebles, sillón, mesa, escritorio, sofá',
    },
    {
        categoryId: 'medical',
        label: 'medicamentos, farmacia, hospital, receta',
    },
    {
        categoryId: 'fragile',
        label: 'vidrio, cristal, frágil, cerámica',
    },
];

const SAMPLE_DESCRIPTIONS = [
    'Quiero trasladar un sillón de tres plazas y un monitor',
    'envío de medicamentos urgentes desde el hospital',
    'traslado de vidrio templado para obra',
];

async function buildStrategy(name: string): Promise<ClassificationStrategy> {
    switch (name) {
        case 'keyword':
            return new KeywordHeuristicStrategy([
                { categoryId: 'electronics', keywords: ['monitor', 'laptop', 'computadora'] },
                { categoryId: 'furniture', keywords: ['sillon', 'sillón', 'mesa', 'sofa'] },
                { categoryId: 'medical', keywords: ['medicamento', 'farmacia', 'hospital'] },
                { categoryId: 'fragile', keywords: ['vidrio', 'cristal'] },
            ]);
        case 'semantic':
            return SemanticSearchStrategy.create(
                MOVE_CATEGORIES.map((c) => ({
                    categoryId: c.categoryId,
                    representativeText: c.label,
                })),
                new TransformersEmbeddingProvider()
            );
        case 'llm':
        default:
            return new LocalLlmClassificationStrategy(MOVE_CATEGORIES, new OllamaLlmProvider());
    }
}

async function main(): Promise<void> {
    const strategyArg = process.argv.find((a) => a.startsWith('--strategy='))?.split('=')[1]
        ?? (process.argv.includes('--strategy') ? process.argv[process.argv.indexOf('--strategy') + 1] : 'llm');

    console.log(`\nEstrategia: ${strategyArg}\n`);

    const strategy = await buildStrategy(strategyArg);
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
