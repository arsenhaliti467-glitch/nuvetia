
-- Add image_url column to products table
ALTER TABLE products ADD COLUMN image_url VARCHAR(500);

-- Add missing columns to inventory table
ALTER TABLE inventory ADD COLUMN location_type location_type NOT NULL DEFAULT 'warehouse';
ALTER TABLE inventory ADD COLUMN store_id UUID REFERENCES stores(id) ON DELETE CASCADE;
ALTER TABLE inventory ADD COLUMN min_quantity INTEGER DEFAULT 0;
ALTER TABLE inventory ADD COLUMN last_updated TIMESTAMP WITH TIME ZONE DEFAULT NOW();

-- Add constraint to ensure proper location references
ALTER TABLE inventory ADD CONSTRAINT inventory_location_check CHECK (
    (location_type = 'warehouse' AND warehouse_id IS NOT NULL AND store_id IS NULL)
    OR
    (location_type = 'store' AND store_id IS NOT NULL AND warehouse_id IS NULL)
);

-- Add unique constraint for product-location combination
ALTER TABLE inventory ADD CONSTRAINT inventory_location_unique UNIQUE (product_id, location_type, warehouse_id, store_id);

-- Create indexes for new columns
CREATE INDEX idx_inventory_store_id ON inventory(store_id);
CREATE INDEX idx_inventory_location_type ON inventory(location_type);
CREATE INDEX idx_inventory_product_location ON inventory(product_id, location_type, warehouse_id, store_id);
;
