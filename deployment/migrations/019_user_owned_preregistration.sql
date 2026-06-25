-- El cliente empresa es un usuario (rol Company), ya no hay companyId separado del customerId.
ALTER TABLE core.bookings DROP COLUMN IF EXISTS company_id;

ALTER TABLE core.pre_registered_goods RENAME COLUMN company_id TO user_id;

DROP INDEX IF EXISTS core.idx_pre_registered_goods_company;
CREATE INDEX idx_pre_registered_goods_user ON core.pre_registered_goods (user_id);
