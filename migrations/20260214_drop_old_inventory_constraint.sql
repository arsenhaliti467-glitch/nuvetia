-- Drop the old 2-column unique constraint that conflicts with the 4-column constraint
-- This fixes the duplicate key error when updating inventory quantities
ALTER TABLE inventory DROP CONSTRAINT IF EXISTS inventory_product_id_warehouse_id_key;
