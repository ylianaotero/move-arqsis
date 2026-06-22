ALTER TABLE transfers.transfers
    ADD COLUMN generates_alerts BOOLEAN NOT NULL DEFAULT false;
