import type { IdGenerator } from '@move/shared/application';

export function createFakeIdGenerator(ids: string[]): IdGenerator {
    let index = 0;
    return {
        next: () => {
            const id = ids[index];
            if (!id) {
                throw new Error('No more fake ids configured.');
            }
            index += 1;
            return id;
        },
    };
}
