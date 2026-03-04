-- Regenerate warehouse codes sequentially (WH-001, WH-002, WH-003...)
-- Ordered by created_at to maintain insertion order
-- This directly overwrites existing codes without resetting to NULL first
UPDATE warehouses
SET code = 'WH-' || LPAD(row_num::TEXT, 3, '0')
FROM (
    SELECT id, ROW_NUMBER() OVER (ORDER BY created_at) as row_num
    FROM warehouses
) AS numbered
WHERE warehouses.id = numbered.id;

-- Regenerate store codes sequentially (ST-001, ST-002, ST-003...)
-- Ordered by created_at to maintain insertion order
-- This directly overwrites existing codes without resetting to NULL first
UPDATE stores
SET code = 'ST-' || LPAD(row_num::TEXT, 3, '0')
FROM (
    SELECT id, ROW_NUMBER() OVER (ORDER BY created_at) as row_num
    FROM stores
) AS numbered
WHERE stores.id = numbered.id;;
