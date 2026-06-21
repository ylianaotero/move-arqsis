CREATE INDEX idx_bookings_status_created_at
    ON core.bookings (status, created_at DESC);
