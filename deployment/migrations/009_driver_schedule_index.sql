-- F12/F13: driver schedule conflict checks (symmetric to vehicle index in 007).
CREATE INDEX idx_transfers_driver_schedule
    ON transfers.transfers (driver_id, scheduled_at)
    WHERE driver_id IS NOT NULL AND status IN ('assigned', 'in_progress');
