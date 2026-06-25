ALTER TABLE core.bookings ADD COLUMN updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP;
UPDATE core.bookings SET updated_at = created_at WHERE updated_at IS NULL;
ALTER TABLE core.bookings ALTER COLUMN updated_at SET NOT NULL;
