-- F12: assignment fields and booking snapshot on transfers.
ALTER TABLE transfers.transfers ADD COLUMN scheduled_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE transfers.transfers ADD COLUMN origin TEXT NOT NULL DEFAULT '';
ALTER TABLE transfers.transfers ADD COLUMN destination TEXT NOT NULL DEFAULT '';
ALTER TABLE transfers.transfers ADD COLUMN goods JSONB NOT NULL DEFAULT '[]';
ALTER TABLE transfers.transfers ADD COLUMN vehicle_id TEXT;
ALTER TABLE transfers.transfers ADD COLUMN driver_id TEXT;
ALTER TABLE transfers.transfers ADD COLUMN assigned_at TIMESTAMPTZ;

CREATE INDEX idx_transfers_vehicle_schedule
    ON transfers.transfers (vehicle_id, scheduled_at)
    WHERE vehicle_id IS NOT NULL AND status IN ('assigned', 'in_progress');
