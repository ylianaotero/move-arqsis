CREATE SCHEMA IF NOT EXISTS telemetry;

CREATE TABLE telemetry.gps_positions (
    id TEXT PRIMARY KEY,
    device_id TEXT NOT NULL,
    transfer_id TEXT,
    latitude DOUBLE PRECISION NOT NULL,
    longitude DOUBLE PRECISION NOT NULL,
    recorded_at TIMESTAMPTZ NOT NULL,
    received_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX idx_gps_positions_transfer_recorded
    ON telemetry.gps_positions (transfer_id, recorded_at DESC);

CREATE INDEX idx_gps_positions_device_recorded
    ON telemetry.gps_positions (device_id, recorded_at DESC);

CREATE TABLE telemetry.alerts (
    id TEXT PRIMARY KEY,
    transfer_id TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('red_zone_entry', 'prolonged_stop')),
    status TEXT NOT NULL CHECK (status IN ('active', 'resolved')),
    description TEXT NOT NULL,
    latitude DOUBLE PRECISION,
    longitude DOUBLE PRECISION,
    triggered_at TIMESTAMPTZ NOT NULL,
    resolved_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX idx_alerts_transfer_status
    ON telemetry.alerts (transfer_id, status);

CREATE INDEX idx_alerts_status_triggered
    ON telemetry.alerts (status, triggered_at DESC);
