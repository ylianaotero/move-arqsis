import { getDistance } from 'geolib';
import type { GeoLocation } from '@move/shared/domain';

import { BookingValidationError } from './errors';

export const SAME_LOCATION_ERROR = 'Origin and destination must be different locations.';

export function geoDistanceMeters(a: GeoLocation, b: GeoLocation): number {
    return getDistance(
        { latitude: a.latitude, longitude: a.longitude },
        { latitude: b.latitude, longitude: b.longitude }
    );
}

export function validateDistinctGeoLocations(
    origin: GeoLocation,
    destination: GeoLocation
): string[] {
    if (geoDistanceMeters(origin, destination) <= 0) {
        return [SAME_LOCATION_ERROR];
    }
    return [];
}

export function validateGeoLocation(location: unknown, fieldName: string): string[] {
    const errors: string[] = [];

    if (!location || typeof location !== 'object' || Array.isArray(location)) {
        errors.push(`${fieldName} must be an object with latitude and longitude.`);
        return errors;
    }

    const value = location as Record<string, unknown>;

    if (value.label !== undefined && value.label !== null) {
        if (typeof value.label !== 'string') {
            errors.push(`${fieldName}.label must be a string when provided.`);
        }
    }

    if (typeof value.latitude !== 'number' || !Number.isFinite(value.latitude)) {
        errors.push(`${fieldName}.latitude must be a finite number.`);
    } else if (value.latitude < -90 || value.latitude > 90) {
        errors.push(`${fieldName}.latitude must be between -90 and 90.`);
    }

    if (typeof value.longitude !== 'number' || !Number.isFinite(value.longitude)) {
        errors.push(`${fieldName}.longitude must be a finite number.`);
    } else if (value.longitude < -180 || value.longitude > 180) {
        errors.push(`${fieldName}.longitude must be between -180 and 180.`);
    }

    return errors;
}

export function parseGeoLocation(value: unknown, fieldName: string): GeoLocation {
    const errors = validateGeoLocation(value, fieldName);
    if (errors.length > 0) {
        throw new BookingValidationError(errors);
    }

    const raw = value as Record<string, unknown>;
    const label = typeof raw.label === 'string' ? raw.label.trim() : undefined;

    return {
        ...(label ? { label } : {}),
        latitude: raw.latitude as number,
        longitude: raw.longitude as number,
    };
}
