-- ============================================================================
-- PHASE 1: BACKUP CURRENT DATA
-- ============================================================================

-- Create backup tables with current data
CREATE TABLE IF NOT EXISTS warehouses_backup_20260214 AS 
SELECT * FROM warehouses;

CREATE TABLE IF NOT EXISTS stores_backup_20260214 AS 
SELECT * FROM stores;

-- ============================================================================
-- PHASE 2: REGENERATE WAREHOUSE CODES
-- ============================================================================

-- Update warehouse codes with new sequential format
-- Format: WH-001, WH-002, WH-003, etc.
-- Ordered by created_at to maintain chronological order
WITH warehouse_order AS (
    SELECT id, 
           ROW_NUMBER() OVER (ORDER BY created_at) as row_num
    FROM warehouses
    WHERE is_active = true
)
UPDATE warehouses w
SET code = 'WH-' || LPAD(wo.row_num::TEXT, 3, '0')
FROM warehouse_order wo
WHERE w.id = wo.id;

-- Handle inactive warehouses with separate prefix
DO $$
DECLARE
    inactive_row RECORD;
    counter INTEGER := 1;
BEGIN
    FOR inactive_row IN 
        SELECT id FROM warehouses WHERE is_active = false ORDER BY created_at
    LOOP
        UPDATE warehouses 
        SET code = 'WH-INA-' || LPAD(counter::TEXT, 3, '0')
        WHERE id = inactive_row.id;
        counter := counter + 1;
    END LOOP;
END $$;

-- ============================================================================
-- PHASE 3: REGENERATE STORE CODES
-- ============================================================================

-- Update store codes with new sequential format
-- Format: ST-001, ST-002, ST-003, etc.
-- Ordered by created_at to maintain chronological order
WITH store_order AS (
    SELECT id, 
           ROW_NUMBER() OVER (ORDER BY created_at) as row_num
    FROM stores
    WHERE is_active = true
)
UPDATE stores s
SET code = 'ST-' || LPAD(so.row_num::TEXT, 3, '0')
FROM store_order so
WHERE s.id = so.id;

-- Handle inactive stores with separate prefix
DO $$
DECLARE
    inactive_row RECORD;
    counter INTEGER := 1;
BEGIN
    FOR inactive_row IN 
        SELECT id FROM stores WHERE is_active = false ORDER BY created_at
    LOOP
        UPDATE stores 
        SET code = 'ST-INA-' || LPAD(counter::TEXT, 3, '0')
        WHERE id = inactive_row.id;
        counter := counter + 1;
    END LOOP;
END $$;;
