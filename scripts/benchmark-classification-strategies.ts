/**
 * R10 — compara keyword, semantic y llm: precisión y latencia sobre casos etiquetados.
 *
 * Uso:
 *   npm run bench:r10:classify
 *   npm run bench:r10:classify -- --strategy llm
 *   npm run bench:r10:classify -- --verbose
 *   OLLAMA_BASE_URL=http://localhost:11434 npm run bench:r10:classify -- --strategy llm
 */

import { loadMoveCategoriesFromCsv } from '@move/shared/infrastructure';
import type { MoveCategory } from '@move/shared/domain';

import { createGoodsClassifier } from '../modules/core/src/bootstrap/goodsClassifier';
import {
    parseStrategyId,
    type ClassificationStrategyId,
} from '../modules/core/src/bootstrap/classificationStrategy';
import {
    CLASSIFICATION_BENCHMARK_CASES,
    type BenchmarkCaseTag,
    type ClassificationBenchmarkCase,
} from './classification-benchmark-cases';

const ALL_STRATEGIES: ClassificationStrategyId[] = ['keyword', 'semantic', 'llm'];

type CaseResult = {
    caseId: string;
    tag: BenchmarkCaseTag;
    ok: boolean;
    elapsedMs: number;
    got: string | null;
    expected: string | null;
    description: string;
};

type StrategySummary = {
    strategyId: ClassificationStrategyId;
    correct: number;
    total: number;
    nullCount: number;
    latenciesMs: number[];
    byTag: Map<BenchmarkCaseTag, { correct: number; total: number }>;
    misses: CaseResult[];
};

function resolveStrategies(): ClassificationStrategyId[] {
    const flag = process.argv.find((a) => a.startsWith('--strategy='))?.split('=')[1]
        ?? (process.argv.includes('--strategy')
            ? process.argv[process.argv.indexOf('--strategy') + 1]
            : undefined);

    if (!flag || flag === 'all') {
        return ALL_STRATEGIES;
    }
    return [parseStrategyId(flag, '--strategy')];
}

function isVerbose(): boolean {
    return process.argv.includes('--verbose');
}

function idByEnglishName(categories: MoveCategory[], nameEn: string): string {
    const category = categories.find((candidate) => candidate.nameEn === nameEn);
    if (!category) {
        throw new Error(`Category "${nameEn}" not found in the MOVE CSV catalog.`);
    }
    return category.id;
}

function resolveExpectedIds(
    categories: MoveCategory[],
    testCase: ClassificationBenchmarkCase
): { primary: string | null; acceptable: Set<string | null> } {
    const acceptableNames =
        testCase.acceptableEnglishNames ??
        (testCase.expectedEnglishName ? [testCase.expectedEnglishName] : []);

    if (testCase.expectedEnglishName === null && acceptableNames.length === 0) {
        return { primary: null, acceptable: new Set([null]) };
    }

    const acceptable = new Set<string | null>(
        acceptableNames.map((name) => idByEnglishName(categories, name))
    );

    const primary = testCase.expectedEnglishName
        ? idByEnglishName(categories, testCase.expectedEnglishName)
        : null;

    if (primary !== null) {
        acceptable.add(primary);
    }

    return { primary, acceptable };
}

function isCorrect(got: string | null, acceptable: Set<string | null>): boolean {
    return acceptable.has(got);
}

function percentile(sortedMs: number[], p: number): number {
    if (sortedMs.length === 0) {
        return 0;
    }
    const index = Math.ceil((p / 100) * sortedMs.length) - 1;
    return sortedMs[Math.max(0, index)] ?? 0;
}

function recordTag(
    byTag: Map<BenchmarkCaseTag, { correct: number; total: number }>,
    tag: BenchmarkCaseTag,
    ok: boolean
): void {
    const bucket = byTag.get(tag) ?? { correct: 0, total: 0 };
    bucket.total += 1;
    if (ok) {
        bucket.correct += 1;
    }
    byTag.set(tag, bucket);
}

async function benchmarkStrategy(
    strategyId: ClassificationStrategyId,
    categories: MoveCategory[],
    verbose: boolean
): Promise<StrategySummary> {
    console.log(`\n=== ${strategyId} ===`);

    const classifier = await createGoodsClassifier(categories, { strategyId });
    const latenciesMs: number[] = [];
    const byTag = new Map<BenchmarkCaseTag, { correct: number; total: number }>();
    const misses: CaseResult[] = [];
    let correct = 0;
    let nullCount = 0;

    for (const testCase of CLASSIFICATION_BENCHMARK_CASES) {
        const { primary, acceptable } = resolveExpectedIds(categories, testCase);

        const start = performance.now();
        const result = await classifier.classify(testCase.description);
        const elapsedMs = performance.now() - start;
        latenciesMs.push(elapsedMs);

        const ok = isCorrect(result.categoryId, acceptable);
        if (ok) {
            correct += 1;
        } else {
            misses.push({
                caseId: testCase.id,
                tag: testCase.tag,
                ok,
                elapsedMs,
                got: result.categoryId,
                expected: primary,
                description: testCase.description,
            });
        }
        if (result.categoryId === null) {
            nullCount += 1;
        }

        recordTag(byTag, testCase.tag, ok);

        if (verbose || !ok) {
            const mark = ok ? 'OK' : 'MISS';
            const acceptableLabel =
                testCase.acceptableEnglishNames && testCase.acceptableEnglishNames.length > 1
                    ? `uno de [${testCase.acceptableEnglishNames.join(', ')}]`
                    : (testCase.expectedEnglishName ?? 'null');
            console.log(
                `  [${mark}] ${elapsedMs.toFixed(0)}ms | ${testCase.id} | "${testCase.description.slice(0, 55)}${testCase.description.length > 55 ? '…' : ''}" → ${result.categoryId ?? 'null'} (esperado ${acceptableLabel})`
            );
        }
    }

    const sorted = [...latenciesMs].sort((a, b) => a - b);
    const precision = (correct / CLASSIFICATION_BENCHMARK_CASES.length) * 100;

    console.log('');
    console.log(`  Precisión:  ${correct}/${CLASSIFICATION_BENCHMARK_CASES.length} (${precision.toFixed(1)}%)`);
    console.log(`  Latencia:   p50 ${percentile(sorted, 50).toFixed(0)} ms | p95 ${percentile(sorted, 95).toFixed(0)} ms | max ${sorted[sorted.length - 1]?.toFixed(0) ?? 0} ms`);
    console.log(`  null→F19:   ${nullCount}/${CLASSIFICATION_BENCHMARK_CASES.length}`);

    console.log('  Por etiqueta:');
    for (const [tag, stats] of [...byTag.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
        const pct = stats.total > 0 ? ((stats.correct / stats.total) * 100).toFixed(0) : '0';
        console.log(`    ${tag.padEnd(12)} ${stats.correct}/${stats.total} (${pct}%)`);
    }

    if (!verbose && misses.length > 0) {
        console.log(`  Fallos (${misses.length}): use --verbose para ver todos los casos`);
    }

    return {
        strategyId,
        correct,
        total: CLASSIFICATION_BENCHMARK_CASES.length,
        nullCount,
        latenciesMs,
        byTag,
        misses,
    };
}

function printComparisonTable(summaries: StrategySummary[]): void {
    console.log('\n=== Comparación R10 ===');
    console.log(
        'Estrategia'.padEnd(12) +
            'Precisión'.padEnd(14) +
            'p50 (ms)'.padEnd(12) +
            'p95 (ms)'.padEnd(12) +
            'null'
    );
    for (const summary of summaries) {
        const sorted = [...summary.latenciesMs].sort((a, b) => a - b);
        const pct = ((summary.correct / summary.total) * 100).toFixed(1);
        console.log(
            summary.strategyId.padEnd(12) +
                `${summary.correct}/${summary.total} (${pct}%)`.padEnd(14) +
                `${percentile(sorted, 50).toFixed(0)}`.padEnd(12) +
                `${percentile(sorted, 95).toFixed(0)}`.padEnd(12) +
                `${summary.nullCount}`
        );
    }
}

async function main(): Promise<void> {
    const strategies = resolveStrategies();
    const verbose = isVerbose();
    const categories = loadMoveCategoriesFromCsv();

    console.log(`Catálogo MOVE: ${categories.length} categorías`);
    console.log(`Casos etiquetados: ${CLASSIFICATION_BENCHMARK_CASES.length}`);
    console.log(`Estrategias: ${strategies.join(', ')}`);
    if (!verbose) {
        console.log('(solo se listan fallos; agregá --verbose para cada caso)');
    }
    if (strategies.includes('llm')) {
        console.log(`OLLAMA_BASE_URL: ${process.env.OLLAMA_BASE_URL ?? 'http://127.0.0.1:11434'}`);
        console.log(`OLLAMA_MODEL: ${process.env.OLLAMA_MODEL ?? 'llama3.2:1b'}`);
    }

    const summaries: StrategySummary[] = [];
    for (const strategyId of strategies) {
        summaries.push(await benchmarkStrategy(strategyId, categories, verbose));
    }

    if (summaries.length > 1) {
        printComparisonTable(summaries);
    }

    console.log('\nListo.\n');
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
