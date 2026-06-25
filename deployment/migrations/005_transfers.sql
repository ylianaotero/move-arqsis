-- Traslados (servicio transfers).
CREATE TABLE transfers.transfers (
    id TEXT PRIMARY KEY,
    booking_id TEXT NOT NULL UNIQUE,
    customer_id TEXT NOT NULL,
    status TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX idx_transfers_customer_created_at
    ON transfers.transfers (customer_id, created_at DESC);
