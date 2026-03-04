-- Drop the old 2-column unique constraint that conflicts with the 4-column constraint
ALTER TABLE inventory DROP CONSTRAINT IF EXISTS inventory_product_id_warehouse_id_key;;
