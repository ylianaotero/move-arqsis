-- F5: coordenadas geográficas y costo cotizado en reservas.
ALTER TABLE core.bookings
    ADD COLUMN origin_label TEXT,
    ADD COLUMN origin_latitude DOUBLE PRECISION,
    ADD COLUMN origin_longitude DOUBLE PRECISION,
    ADD COLUMN destination_label TEXT,
    ADD COLUMN destination_latitude DOUBLE PRECISION,
    ADD COLUMN destination_longitude DOUBLE PRECISION,
    ADD COLUMN cost NUMERIC;

UPDATE core.bookings
SET
    origin_label = origin,
    origin_latitude = -34.9058944,
    origin_longitude = -56.1913092,
    destination_label = destination,
    destination_latitude = -34.923056,
    destination_longitude = -56.159444
WHERE origin IS NOT NULL;

ALTER TABLE core.bookings
    ALTER COLUMN origin_latitude SET NOT NULL,
    ALTER COLUMN origin_longitude SET NOT NULL,
    ALTER COLUMN destination_latitude SET NOT NULL,
    ALTER COLUMN destination_longitude SET NOT NULL;

ALTER TABLE core.bookings
    DROP COLUMN origin,
    DROP COLUMN destination;
