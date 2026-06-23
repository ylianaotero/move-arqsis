-- F12: F8 category rule snapshots from bookings.created.
ALTER TABLE transfers.transfers
    ADD COLUMN categories JSONB NOT NULL DEFAULT '[]';
