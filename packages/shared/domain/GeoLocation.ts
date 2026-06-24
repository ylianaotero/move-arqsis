export interface GeoPoint {
    latitude: number;
    longitude: number;
}

/** Geographic endpoint for a booking route (F5). Optional label for display. */
export interface GeoLocation extends GeoPoint {
    label?: string;
}

export function formatGeoLocationLabel(location: GeoLocation): string {
    const label = location.label?.trim();
    if (label) {
        return label;
    }
    return `${location.latitude},${location.longitude}`;
}
