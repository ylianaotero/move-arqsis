CREATE TABLE IF NOT EXISTS public.payments (
    id UUID PRIMARY KEY,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL,
    amount NUMERIC(12, 2) NOT NULL,
    currency VARCHAR(3) NOT NULL,
    payment_method_id VARCHAR(255),
    status VARCHAR(50) NOT NULL,
    authorization_code VARCHAR(255),
    custom_id VARCHAR(255) NOT NULL,
    external_id VARCHAR(255),
    operation_message TEXT
);
