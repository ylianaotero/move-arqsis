-- Vehículos (F10, servicio transfers).
CREATE TABLE transfers.vehicles (
    id TEXT PRIMARY KEY,
    license_plate TEXT NOT NULL UNIQUE,
    type TEXT NOT NULL,
    capacity NUMERIC NOT NULL CHECK (capacity > 0),
    available BOOLEAN NOT NULL,
    gps_device_id TEXT NOT NULL UNIQUE,
    custom_characteristics JSONB NOT NULL DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);