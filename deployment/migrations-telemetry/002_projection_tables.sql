-- Minimal CQRS projection of transfers state for F14–F16.

CREATE TABLE telemetry.projected_gps_devices (
    gps_device_id TEXT PRIMARY KEY
);

CREATE TABLE telemetry.projected_active_transfers (
    gps_device_id TEXT PRIMARY KEY,
    transfer_id TEXT NOT NULL,
    vehicle_id TEXT NOT NULL,
    category_ids TEXT[] NOT NULL DEFAULT '{}',
    generates_alerts BOOLEAN NOT NULL
);

CREATE INDEX idx_projected_active_transfers_transfer
    ON telemetry.projected_active_transfers (transfer_id);

CREATE TABLE telemetry.projected_zones (
    zone_id TEXT PRIMARY KEY,
    zone_type TEXT NOT NULL CHECK (zone_type IN ('red', 'preferential')),
    polygon JSONB NOT NULL
);
