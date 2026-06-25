CREATE SCHEMA IF NOT EXISTS api;

CREATE TABLE IF NOT EXISTS api.users (
    id VARCHAR(50) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    birthdate VARCHAR(50) NOT NULL,
    phone VARCHAR(50) NOT NULL,
    role VARCHAR(50) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE
);

-- Seed initial users
INSERT INTO api.users (id, name, email, birthdate, phone, role, is_active) VALUES
('1', 'Admin User', 'admin@move.com', '1980-01-01', '099123456', 'Administrator', true),
('2', 'Operator User', 'operator@move.com', '1985-05-10', '099234567', 'Operator', true),
('3', 'Driver User', 'driver@move.com', '1990-10-20', '099345678', 'Driver', true),
('4', 'Individual User', 'individual@move.com', '1995-12-12', '099456789', 'Individual', true),
('5', 'Company User', 'company@move.com', '1970-02-28', '099567890', 'Company', true),
('6', 'System Admin', 'sysadmin@move.com', '1980-01-01', '000000000', 'Sysadmin', true)
ON CONFLICT (id) DO NOTHING;
