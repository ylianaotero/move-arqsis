import { describe, expect, it } from 'vitest';

import { parseMoveCategoriesCsv } from '../../infrastructure/parseMoveCategoriesCsv';

describe('parseMoveCategoriesCsv', () => {
    it('ignora la cabecera y parsea una fila simple', () => {
        const csv = [
            'id,category_name,category_name_es,description;;',
            '"56,Computer Monitors,Monitores de Computadora,""Envío de monitores y pantallas para computadora: monitores LED, IPS, OLED y 4K"";',
        ].join('\n');

        const categories = parseMoveCategoriesCsv(csv);

        expect(categories).toHaveLength(1);
        expect(categories[0]).toMatchObject({
            id: '56',
            nameEn: 'Computer Monitors',
            nameEs: 'Monitores de Computadora',
            source: 'csv',
        });
        expect(categories[0]?.description).toContain('monitores y pantallas para computadora');
    });

    it('parsea nombres entre comillas que contienen comas', () => {
        const csv =
            '"9,""Arts, Crafts & Sewing Storage"",""Almacenamiento para Arte, Manualidades y Costura"",""Envío de soluciones de almacenamiento para manualidades.""";';

        const categories = parseMoveCategoriesCsv(csv);

        expect(categories).toHaveLength(1);
        expect(categories[0]).toMatchObject({
            id: '9',
            nameEn: 'Arts, Crafts & Sewing Storage',
            nameEs: 'Almacenamiento para Arte, Manualidades y Costura',
        });
    });

    it('tolera descripciones con ; intercalado y comillas sueltas', () => {
        const csv =
            '"1,Beading & Jewelry Making,Abalorios y Fabricación de Joyería,""Envío de insumos: cuentas de vidrio, cristal";" mostacillas, rocallas y kits de bisutería.""";';

        const categories = parseMoveCategoriesCsv(csv);

        expect(categories).toHaveLength(1);
        expect(categories[0]?.id).toBe('1');
        expect(categories[0]?.nameEn).toBe('Beading & Jewelry Making');
        expect(categories[0]?.nameEs).toBe('Abalorios y Fabricación de Joyería');
        expect(categories[0]?.description).not.toContain('"');
        expect(categories[0]?.description).not.toContain(';');
        expect(categories[0]?.description).toContain('mostacillas');
    });

    it('descarta líneas vacías y sin id numérico', () => {
        const csv = ['', '   ', 'no-empieza-con-numero,foo,bar,baz'].join('\n');

        expect(parseMoveCategoriesCsv(csv)).toHaveLength(0);
    });
});
