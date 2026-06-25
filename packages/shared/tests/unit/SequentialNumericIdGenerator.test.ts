import { describe, expect, it } from 'vitest';

import { SequentialNumericIdGenerator } from '../../infrastructure/SequentialNumericIdGenerator';

describe('SequentialNumericIdGenerator', () => {
    it('returns incrementing numeric ids as strings', () => {
        const generator = new SequentialNumericIdGenerator();

        expect(generator.next()).toBe('1');
        expect(generator.next()).toBe('2');
        expect(generator.next()).toBe('3');
    });

    it('starts from the seeded value so it does not collide with existing ids', () => {
        const generator = new SequentialNumericIdGenerator(167);

        expect(generator.next()).toBe('167');
        expect(generator.next()).toBe('168');
    });

    it('never returns a value below 1 even with invalid starts', () => {
        const generator = new SequentialNumericIdGenerator(0);

        expect(generator.next()).toBe('1');
    });
});
