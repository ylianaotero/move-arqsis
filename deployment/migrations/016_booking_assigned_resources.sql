-- F7: proyección persistida de transfers.assigned en core.bookings.
ALTER TABLE core.bookings
    ADD COLUMN assigned_transfer_id TEXT,
    ADD COLUMN assigned_vehicle_id TEXT,
    ADD COLUMN assigned_driver_id TEXT,
    ADD COLUMN assigned_at TIMESTAMPTZ;
