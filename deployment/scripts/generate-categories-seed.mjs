/**
 * Genera deployment/migrations/004_seed_categories.sql desde el CSV
 * Ejecutar: npm run generate:categories-seed
 */
import { writeFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

import { loadMoveCategoriesFromCsv } from '../../packages/shared/dist/infrastructure/loadMoveCategoriesFromCsv.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUTPUT = join(__dirname, '..', 'migrations', '004_seed_categories.sql');

function sqlLiteral(value) {
    return `'${value.replace(/'/g, "''")}'`;
}

const categories = loadMoveCategoriesFromCsv();
const lines = [
    '-- Seed del catálogo MOVE (CSV). Generado por npm run generate:categories-seed',
    '-- Reemplaza categorías con source csv, las creadas por admin (source admin) no se tocan.',
    'DELETE FROM core.categories WHERE source = \'csv\';',
    '',
    'INSERT INTO core.categories (id, name_en, name_es, description, source)',
    'VALUES',
];

const values = categories.map((category, index) => {
    const row = `    (${sqlLiteral(category.id)}, ${sqlLiteral(category.nameEn)}, ${sqlLiteral(category.nameEs)}, ${sqlLiteral(category.description)}, 'csv')`;
    return index < categories.length - 1 ? `${row},` : row;
});

lines.push(...values);
lines.push(';', '');

writeFileSync(OUTPUT, lines.join('\n'), 'utf8');
console.log(`Wrote ${categories.length} categories to ${OUTPUT}`);
