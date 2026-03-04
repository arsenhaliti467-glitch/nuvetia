-- Migration: Reset and regenerate warehouse and store identifiers from scratch
-- Date: 2026-02-14
-- Description: Completely resets all warehouse and store codes to NULL, then regenerates them sequentially

-- Step 1: Reset ALL warehouse codes to NULL
UPDATE warehouses SET code = NULL;

-- Step 2: Reset ALL store codes to NULL
UPDATE stores SET code = NULL;

-- Step 3: Regenerate warehouse codes sequentially (WH-001, WH-002, WH-003...)
-- Ordered by created_at to maintain insertion order
UPDATE warehouses
SET code = 'WH-' || LPAD(row_num::TEXT, 3, '0')
FROM (
    SELECT id, ROW_NUMBER() OVER (ORDER BY created_at) as row_num
    FROM warehouses
) AS numbered
WHERE warehouses.id = numbered.id;

-- Step 4: Regenerate store codes sequentially (ST-001, ST-002, ST-003...)
-- Ordered by created_at to maintain insertion order
UPDATE stores
SET code = 'ST-' || LPAD(row_num::TEXT, 3, '0')
FROM (
    SELECT id, ROW_NUMBER() OVER (ORDER BY created_at) as row_num
    FROM stores
) AS numbered
WHERE stores.id = numbered.id;
