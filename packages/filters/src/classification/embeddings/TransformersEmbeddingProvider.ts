import type { EmbeddingProvider } from './EmbeddingProvider';

const DEFAULT_MODEL = 'Xenova/paraphrase-multilingual-MiniLM-L12-v2';

type TransformersModule = typeof import('@xenova/transformers');

/** Loads the ESM-only @xenova/transformers package from compiled CommonJS output. */
function loadTransformersModule(): Promise<TransformersModule> {
    return new Function('return import("@xenova/transformers")')() as Promise<TransformersModule>;
}

type FeatureExtractionPipeline = (
    text: string,
    options: { pooling: 'mean'; normalize: boolean }
) => Promise<{ data: Float32Array | number[] }>;

/**
 * Local embeddings with @xenova/transformers.
 */
export class TransformersEmbeddingProvider implements EmbeddingProvider {
    private pipelinePromise: Promise<FeatureExtractionPipeline> | null = null;

    constructor(private readonly modelId: string = DEFAULT_MODEL) {}

    async embed(text: string): Promise<number[]> {
        const pipe = await this.getPipeline();
        const output = await pipe(text, { pooling: 'mean', normalize: true });
        return Array.from(output.data);
    }

    private getPipeline(): Promise<FeatureExtractionPipeline> {
        if (!this.pipelinePromise) {
            this.pipelinePromise = (async () => {
                const { pipeline } = await loadTransformersModule();
                return pipeline('feature-extraction', this.modelId) as Promise<FeatureExtractionPipeline>;
            })();
        }
        return this.pipelinePromise;
    }
}
