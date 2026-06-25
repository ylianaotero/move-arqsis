-- Supports R1 weekly ranking aggregation over recent company bookings.
CREATE INDEX IF NOT EXISTS idx_bookings_created_at_customer
    ON core.bookings (created_at DESC, customer_id);
