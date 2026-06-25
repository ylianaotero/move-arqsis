-- Catálogo MOVE y preregistro de empresas (servicio core).
CREATE TABLE core.categories (
    id TEXT PRIMARY KEY,
    name_en TEXT NOT NULL,
    name_es TEXT NOT NULL,
    description TEXT NOT NULL,
    source TEXT NOT NULL DEFAULT 'csv' CHECK (source IN ('csv', 'admin'))
);

CREATE TABLE core.category_rules (
    category_id TEXT PRIMARY KEY REFERENCES core.categories (id) ON DELETE CASCADE,
    requires_monitoring BOOLEAN NOT NULL DEFAULT FALSE,
    generates_alerts BOOLEAN NOT NULL DEFAULT FALSE,
    cost_surcharge_percent INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE core.pre_registered_goods (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL,
    description TEXT NOT NULL,
    category_id TEXT NOT NULL REFERENCES core.categories (id),
    value NUMERIC,
    size NUMERIC,
    origin TEXT,
    destination TEXT,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX idx_pre_registered_goods_company
    ON core.pre_registered_goods (company_id);
