import type { EmbeddingProvider } from '../../src/classification/embeddings/EmbeddingProvider';

export type StubEmbeddingRule = {
    /** Si el texto contiene esta subcadena suma el vector indicado. */
    contains: string;
    vector: number[];
};

/**
 * Doble de prueba para {@link EmbeddingProvider}. Solo para tests unitarios sin dependencias externas.
 */
export function createStubEmbeddingProvider(rules: StubEmbeddingRule[]): EmbeddingProvider {
    return {
        async embed(text: string): Promise<number[]> {
            const normalized = text.toLowerCase();
            const dimensions = rules.reduce((max, rule) => Math.max(max, rule.vector.length), 0);
            const acc = new Array<number>(dimensions).fill(0);

            for (const rule of rules) {
                if (!normalized.includes(rule.contains.toLowerCase())) {
                    continue;
                }
                for (let i = 0; i < rule.vector.length; i++) {
                    acc[i] = (acc[i] ?? 0) + rule.vector[i]!;
                }
            }

            return normalizeVector(acc);
        },
    };
}

function normalizeVector(values: number[]): number[] {
    const norm = Math.sqrt(values.reduce((sum, v) => sum + v * v, 0));
    if (norm === 0) {
        return values;
    }
    return values.map((v) => v / norm);
}
