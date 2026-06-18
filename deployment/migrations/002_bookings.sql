-- Reservas y bienes (módulos bookings + catalog en el servicio core).
CREATE TABLE core.bookings (
    id TEXT PRIMARY KEY,
    customer_id TEXT NOT NULL,
    company_id TEXT,
    origin TEXT NOT NULL,
    destination TEXT NOT NULL,
    date TIMESTAMPTZ NOT NULL,
    inferred_category_id TEXT,
    status TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE core.booking_goods (
    booking_id TEXT NOT NULL REFERENCES core.bookings (id) ON DELETE CASCADE,
    position INT NOT NULL,
    description TEXT NOT NULL,
    value NUMERIC,
    size NUMERIC,
    category_id TEXT,
    PRIMARY KEY (booking_id, position)
);

-- F7: consultas por cliente, estado y rangos de fecha.
CREATE INDEX idx_bookings_customer_created_at
    ON core.bookings (customer_id, created_at DESC);

CREATE INDEX idx_bookings_customer_status
    ON core.bookings (customer_id, status);

CREATE INDEX idx_bookings_customer_date
    ON core.bookings (customer_id, date);

-- F8: guard de integridad al borrar categorías.
CREATE INDEX idx_booking_goods_category_id
    ON core.booking_goods (category_id)
    WHERE category_id IS NOT NULL;
