import type { MoveCategory } from '../domain/MoveCategory';

/**
 * Parsea el contenido del CSV de categorías MOVE a una lista de {@link MoveCategory}.
 *
 * El archivo provisto por la cátedra no es un CSV "limpio": cada registro viene envuelto en
 * comillas, con comillas dobladas (`""`) y `;` intercalados dentro de las descripciones. Por eso
 * el parseo es tolerante: extrae id, nombre EN, nombre ES y usa el resto como descripción,
 * saneando los artefactos de comillas y `;`. Como la descripción solo se usa como texto
 * representativo para clasificar, esa limpieza no afecta el resultado.
 */
export function parseMoveCategoriesCsv(content: string): MoveCategory[] {
    const categories: MoveCategory[] = [];

    for (const rawLine of content.split(/\r?\n/)) {
        const line = rawLine.trim();
        if (line.length === 0) {
            continue;
        }
        // Cabecera: id,category_name,category_name_es,description
        if (/^id\s*,/i.test(line)) {
            continue;
        }

        const category = parseLine(line);
        if (category) {
            categories.push(category);
        }
    }

    return categories;
}

function parseLine(line: string): MoveCategory | null {
    let work = line.replace(/[;\s]+$/g, '');
    if (work.startsWith('"')) {
        work = work.slice(1);
    }
    work = work.replace(/""/g, '"');

    const match = work.match(/^(\d+)\s*,(.*)$/);
    if (!match) {
        return null;
    }

    const id = match[1]!;
    const fields = splitCsvFields(match[2]!);
    if (fields.length < 3) {
        return null;
    }

    const nameEn = sanitizeName(fields[0]!);
    const nameEs = sanitizeName(fields[1]!);
    const description = sanitizeDescription(fields.slice(2).join(','));

    if (nameEn.length === 0 && nameEs.length === 0) {
        return null;
    }

    return { id, nameEn, nameEs, description, source: 'csv' };
}

/** Separa por comas respetando las comillas (las comas dentro de comillas no separan). */
function splitCsvFields(input: string): string[] {
    const fields: string[] = [];
    let current = '';
    let inQuotes = false;

    for (const ch of input) {
        if (ch === '"') {
            inQuotes = !inQuotes;
            continue;
        }
        if (ch === ',' && !inQuotes) {
            fields.push(current);
            current = '';
            continue;
        }
        current += ch;
    }
    fields.push(current);

    return fields;
}

function sanitizeName(value: string): string {
    return value
        .replace(/"/g, '')
        .replace(/^[;\s]+|[;\s]+$/g, '')
        .trim();
}

function sanitizeDescription(value: string): string {
    return value
        .replace(/"/g, ' ')
        .replace(/;/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}
