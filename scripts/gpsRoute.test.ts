import { describe, expect, it } from 'vitest';

import { getDistance } from 'geolib';

import { advanceAlongRoute, hasRouteCoordinates } from './gpsRoute';

describe('hasRouteCoordinates', () => {
    it('returns true when both points have latitude and longitude', () => {
        expect(
            hasRouteCoordinates(
                { latitude: -34.9, longitude: -56.19 },
                { latitude: -34.92, longitude: -56.16 }
            )
        ).toBe(true);
    });

    it('returns false when any coordinate is missing', () => {
        expect(
            hasRouteCoordinates({ label: 'Centro' } as { latitude?: number; longitude?: number }, {
                latitude: -34.92,
                longitude: -56.16,
            })
        ).toBe(false);
    });
});

describe('advanceAlongRoute', () => {
    const origin = { latitude: -34.9058944, longitude: -56.1913092 };
    const destination = { latitude: -34.923056, longitude: -56.159444 };

    it('moves toward the destination without overshooting', () => {
        const next = advanceAlongRoute(origin, destination, 500);
        const remainingBefore = getDistance(origin, destination);
        const remainingAfter = getDistance(next, destination);

        expect(remainingAfter).toBeLessThan(remainingBefore);
        expect(remainingBefore - remainingAfter).toBeGreaterThan(400);
        expect(remainingBefore - remainingAfter).toBeLessThanOrEqual(502);
    });

    it('snaps to destination when the step exceeds remaining distance', () => {
        const nearDestination = advanceAlongRoute(
            { latitude: -34.922, longitude: -56.16 },
            destination,
            10_000
        );

        expect(nearDestination.latitude).toBe(destination.latitude);
        expect(nearDestination.longitude).toBe(destination.longitude);
    });
});
