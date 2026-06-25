CREATE TABLE transfers.projected_active_alerts (
    alert_id TEXT PRIMARY KEY,
    transfer_id TEXT NOT NULL,
    alert_type TEXT NOT NULL,
    description TEXT NOT NULL,
    triggered_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX idx_projected_active_alerts_transfer
    ON transfers.projected_active_alerts (transfer_id);
