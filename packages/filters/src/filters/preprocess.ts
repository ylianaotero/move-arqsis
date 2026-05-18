import type { SyncFilterFunction } from '../pipeline/Pipeline';
import type { TextProcessingData } from '../types/TextProcessingData';

/**
 * Normaliza el texto: trim, quita espacios en blanco y lo convierte a minusculas.
 */
export const normalizeDescription: SyncFilterFunction<TextProcessingData> = (ctx) => {
    const normalizedText = ctx.description.trim().replace(/\s+/g, ' ').toLowerCase();
    return { ...ctx, normalizedText };
};

/**
 * Parte el texto normalizado en tokens por espacios. Si no hay contenido, devuelve una lista vacia.
 */
export const tokenizeDescription: SyncFilterFunction<TextProcessingData> = (ctx) => {
    let normalizedForSplit = ctx.normalizedText; 

    // por si se llega a correr este filtro sin haber pasado por el filtro de normalizacion
    if (normalizedForSplit === undefined) {
        normalizedForSplit = '';
    }

    let tokens: string[];
    if (normalizedForSplit.length === 0) {
        tokens = [];
    } else {
        const parts = normalizedForSplit.split(/\s+/);
        tokens = parts.filter((part) => part.length > 0);
    }

    return { ...ctx, tokens };
};
