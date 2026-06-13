import { describe, expect, it } from 'vitest';
import type { MoveCategory } from '@move/shared/domain';

import { deriveKeywords } from '../../src/bootstrap/deriveKeywords';

function category(overrides: Partial<MoveCategory> = {}): MoveCategory {
    return {
        id: '56',
        nameEn: 'Computer Monitors',
        nameEs: 'Monitores de Computadora',
        description: 'monitores LED',
        ...overrides,
    };
}

function terms(category: MoveCategory): string[] {
    return deriveKeywords(category).map((keyword) => keyword.term);
}

function weightOf(category: MoveCategory, term: string): number | undefined {
    return deriveKeywords(category).find((keyword) => keyword.term === term)?.weight;
}

describe('deriveKeywords', () => {
    it('derives keywords from both names and adds an approximate singular form', () => {
        expect(terms(category())).toEqual(
            expect.arrayContaining(['monitores', 'monitor', 'computadora', 'computer', 'monitors'])
        );
    });

    it('also derives keywords from the example description', () => {
        const keywords = terms(
            category({ nameEs: 'Electrónicos', nameEn: 'Electronics', description: 'notebooks y tablets' })
        );

        expect(keywords).toEqual(expect.arrayContaining(['notebooks', 'notebook', 'tablets', 'tablet']));
    });

    it('weighs name keywords above description-only keywords', () => {
        const subject = category({ nameEs: 'Electrónicos', nameEn: 'Electronics', description: 'notebooks' });

        expect(weightOf(subject, 'electronics')).toBeGreaterThan(weightOf(subject, 'notebooks')!);
    });

    it('drops tokens shorter than four characters', () => {
        const keywords = terms(category({ nameEn: 'TV Set', nameEs: 'Tele', description: '' }));

        expect(keywords).not.toContain('tv');
        expect(keywords).not.toContain('set');
        expect(keywords).toContain('tele');
    });

    it('filters out stopwords', () => {
        const keywords = terms(category({ nameEn: 'Home', nameEs: 'Cosas para Casa', description: '' }));

        expect(keywords).not.toContain('para');
        expect(keywords).toEqual(expect.arrayContaining(['cosas', 'cosa', 'casa', 'home']));
    });

    it('does not duplicate keywords', () => {
        const keywords = terms(category({ nameEn: 'Muebles', nameEs: 'Muebles', description: '' }));

        expect(new Set(keywords).size).toBe(keywords.length);
    });

    it('strips the plural "s" for words longer than four characters', () => {
        const keywords = terms(category({ nameEn: 'Boxes things', nameEs: 'Cajas', description: '' }));

        expect(keywords).toContain('cajas');
        expect(keywords).toContain('caja');
    });
});
