import { describe, expect, it } from 'vitest';

import {
    serializeTransferRoutePoint,
    transferHasRouteCoordinates,
} from '../../../src/domain/transferRoute';
import { sampleTransfer } from '../../shared/transferRepository.contract';

describe('serializeTransferRoutePoint', () => {
    it('returns label only when coordinates are null', () => {
        expect(serializeTransferRoutePoint('Centro', null, null)).toEqual({ label: 'Centro' });
    });

    it('includes coordinates when present', () => {
        expect(serializeTransferRoutePoint('Centro', -34.9, -56.19)).toEqual({
            label: 'Centro',
            latitude: -34.9,
            longitude: -56.19,
        });
    });
});

describe('transferHasRouteCoordinates', () => {
    it('detects a full route snapshot', () => {
        expect(
            transferHasRouteCoordinates(
                sampleTransfer({
                    originLatitude: -34.9,
                    originLongitude: -56.19,
                    destinationLatitude: -34.92,
                    destinationLongitude: -56.16,
                })
            )
        ).toBe(true);
    });

    it('returns false when coordinates are missing', () => {
        expect(transferHasRouteCoordinates(sampleTransfer())).toBe(false);
    });
});
