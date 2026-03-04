-- ============================================================================
-- Migration: Regenerate Warehouse and Store Identifiers
-- Date: 2026-02-14
-- Description: Regenerates the `code` column for warehouses and stores
--              with a new sequential format (WH-001, WH-002... for warehouses;
--              ST-001, ST-002... for stores)
-- ============================================================================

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
UPDATE warehouses 
SET code = 'WH-INA-' || LPAD(
    (ROW_NUMBER() OVER (ORDER BY created_at))::TEXT, 3, '0'
)
WHERE is_active = false
  AND id NOT IN (
      SELECT id FROM (
          SELECT id, ROW_NUMBER() OVER (ORDER BY created_at) as rn
          FROM warehouses WHERE is_active = false
      ) sub
  );

-- Alternative approach for inactive warehouses (cleaner)
-- First, update active warehouses, then handle inactive ones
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
END $$;

-- ============================================================================
-- PHASE 4: VERIFICATION QUERIES (COMMENTED OUT - RUN MANUALLY)
-- ============================================================================

/*
-- Verify warehouse codes were updated correctly
SELECT id, code, name, is_active, created_at 
FROM warehouses 
ORDER BY code;

-- Verify store codes were updated correctly
SELECT id, code, name, warehouse_id, is_active, created_at 
FROM stores 
ORDER BY code;

-- Check for duplicate warehouse codes (should return 0 rows)
SELECT code, COUNT(*) as count 
FROM warehouses 
GROUP BY code 
HAVING COUNT(*) > 1;

-- Check for duplicate store codes (should return 0 rows)
SELECT code, COUNT(*) as count 
FROM stores 
GROUP BY code 
HAVING COUNT(*) > 1;

-- Verify foreign key integrity - inventory referencing warehouses
SELECT COUNT(*) as orphan_warehouse_inventory 
FROM inventory i 
WHERE i.warehouse_id IS NOT NULL 
  AND NOT EXISTS (SELECT 1 FROM warehouses w WHERE w.id = i.warehouse_id);

-- Verify foreign key integrity - inventory referencing stores
SELECT COUNT(*) as orphan_store_inventory 
FROM inventory i 
WHERE i.store_id IS NOT NULL 
  AND NOT EXISTS (SELECT 1 FROM stores s WHERE s.id = i.store_id);

-- Verify foreign key integrity - stores referencing warehouses
SELECT COUNT(*) as orphan_stores 
FROM stores s 
WHERE s.warehouse_id IS NOT NULL 
  AND NOT EXISTS (SELECT 1 FROM warehouses w WHERE w.id = s.warehouse_id);

-- Compare old and new codes (from backup)
SELECT 
    wb.code as old_code, 
    w.code as new_code, 
    w.name,
    w.is_active
FROM warehouses w
JOIN warehouses_backup_20260214 wb ON w.id = wb.id
ORDER BY w.code;

SELECT 
    sb.code as old_code, 
    s.code as new_code, 
    s.name,
    s.is_active
FROM stores s
JOIN stores_backup_20260214 sb ON s.id = sb.id
ORDER BY s.code;
*/

-- ============================================================================
-- ROLLBACK QUERIES (COMMENTED OUT - RUN MANUALLY IF NEEDED)
-- ============================================================================

/*
-- ROLLBACK: Restore original codes from backup tables
BEGIN;

-- Restore warehouse codes
UPDATE warehouses w
SET code = wb.code
FROM warehouses_backup_20260214 wb
WHERE w.id = wb.id;

-- Restore store codes
UPDATE stores s
SET code = sb.code
FROM stores_backup_20260214 sb
WHERE s.id = sb.id;

COMMIT;

-- Verify rollback was successful
SELECT id, code, name FROM warehouses ORDER BY code;
SELECT id, code, name FROM stores ORDER BY code;
*/

-- ============================================================================
-- CLEANUP (COMMENTED OUT - RUN AFTER SUCCESSFUL VERIFICATION)
-- ============================================================================

/*
-- Drop backup tables after successful migration and verification
-- Only run this after confirming everything works correctly
DROP TABLE IF EXISTS warehouses_backup_20260214;
DROP TABLE IF EXISTS stores_backup_20260214;
*/

-- ============================================================================
-- END OF MIGRATION
-- ============================================================================
