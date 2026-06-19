CREATE INDEX idx_bookings_created_at_id_desc
    ON core.bookings (created_at DESC, id DESC);
