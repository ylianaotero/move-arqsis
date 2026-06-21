-- F13: when the driver starts the transfer.
ALTER TABLE transfers.transfers ADD COLUMN started_at TIMESTAMPTZ;
