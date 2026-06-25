-- Demo driver used in Postman F12/F13 flows (Laura Silva, F18 example).
INSERT INTO api.users (id, name, email, birthdate, phone, role, is_active) VALUES
('driver-laura', 'Laura Silva', 'laura@move.com', '1992-03-15', '099111222', 'Driver', true)
ON CONFLICT (id) DO NOTHING;
