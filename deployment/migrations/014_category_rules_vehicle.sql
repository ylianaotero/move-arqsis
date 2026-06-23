-- F8: vehicle requirements for F12 (via bookings.created category snapshot).
ALTER TABLE core.category_rules
    ADD COLUMN requires_refrigeration BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN allowed_vehicle_types JSONB NOT NULL DEFAULT '[]';
