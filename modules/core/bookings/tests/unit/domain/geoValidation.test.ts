import { describe, expect, it } from 'vitest';

import {
    SAME_LOCATION_ERROR,
    validateDistinctGeoLocations,
    validateGeoLocation,
} from '../../../src/domain/geoValidation';
import { CENTRO, POCITOS } from '../../fixtures/geoLocations';

describe('validateDistinctGeoLocations', () => {
    it('accepts different coordinates', () => {
        expect(validateDistinctGeoLocations(CENTRO, POCITOS)).toEqual([]);
    });

    it('rejects identical coordinates', () => {
        expect(validateDistinctGeoLocations(CENTRO, CENTRO)).toEqual([SAME_LOCATION_ERROR]);
    });

    it('rejects identical coordinates even when labels differ', () => {
        expect(
            validateDistinctGeoLocations(CENTRO, {
                label: 'Another label',
                latitude: CENTRO.latitude,
                longitude: CENTRO.longitude,
            })
        ).toEqual([SAME_LOCATION_ERROR]);
    });
});

describe('validateGeoLocation', () => {
    it('accepts a valid location', () => {
        expect(validateGeoLocation(CENTRO, 'origin')).toEqual([]);
    });
});
