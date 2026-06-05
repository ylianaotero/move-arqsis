import { existsSync, readFileSync } from 'fs';
import { join } from 'path';

import type { MoveCategory } from '../domain/MoveCategory';
import { parseMoveCategoriesCsv } from './parseMoveCategoriesCsv';

/**
 * Resuelve la ruta del CSV de categorías MOVE provisto por la cátedra.
 * Funciona tanto al ejecutar desde el código fuente (tsx/vitest: `__dirname` apunta a
 * `infrastructure/`) como compilado (`__dirname` apunta a `dist/infrastructure/`, y se cae al
 * archivo fuente que siempre existe en el repo).
 */
function resolveDefaultCsvPath(): string {
    const candidates = [
        join(__dirname, 'data', 'product-categories.csv'),
        join(__dirname, '..', '..', 'infrastructure', 'data', 'product-categories.csv'),
    ];
    return candidates.find((candidate) => existsSync(candidate)) ?? candidates[0]!;
}

/** Ruta por defecto del CSV de categorías MOVE, en `packages/shared/infrastructure/data/`. */
export const DEFAULT_MOVE_CATEGORIES_CSV_PATH = resolveDefaultCsvPath();

/**
 * Carga dinámicamente el catálogo de categorías MOVE desde un CSV.
 * Por defecto usa {@link DEFAULT_MOVE_CATEGORIES_CSV_PATH}; se puede pasar otra ruta
 * (p. ej. configurada por variable de entorno) sin tocar el código que clasifica.
 */
export function loadMoveCategoriesFromCsv(
    csvPath: string = DEFAULT_MOVE_CATEGORIES_CSV_PATH
): MoveCategory[] {
    const content = readFileSync(csvPath, 'utf-8');
    return parseMoveCategoriesCsv(content);
}
