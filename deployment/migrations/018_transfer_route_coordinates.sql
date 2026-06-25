-- Ruta geográfica del traslado (snapshot desde bookings.created) para demo GPS coherente.
ALTER TABLE transfers.transfers
    ADD COLUMN origin_latitude DOUBLE PRECISION,
    ADD COLUMN origin_longitude DOUBLE PRECISION,
    ADD COLUMN destination_latitude DOUBLE PRECISION,
    ADD COLUMN destination_longitude DOUBLE PRECISION;
