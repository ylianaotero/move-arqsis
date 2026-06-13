import { describe, expect, it } from 'vitest';

import { BookingValidationError } from '../../../src/domain/errors';

describe('BookingValidationError', () => {
    it('keeps the list of errors and joins them in the message', () => {
        const error = new BookingValidationError(['Origin is required.', 'The date must be in the future.']);

        expect(error).toBeInstanceOf(Error);
        expect(error.name).toBe('BookingValidationError');
        expect(error.errors).toEqual(['Origin is required.', 'The date must be in the future.']);
        expect(error.message).toBe('Invalid booking: Origin is required.; The date must be in the future.');
    });
});
