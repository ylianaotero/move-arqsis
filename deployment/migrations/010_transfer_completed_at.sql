-- F17: when the transfer is completed.
ALTER TABLE transfers.transfers ADD COLUMN completed_at TIMESTAMPTZ;
