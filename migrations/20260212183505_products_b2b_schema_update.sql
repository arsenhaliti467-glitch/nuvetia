-- Migration: Products B2B Schema Update
-- Description: Adds categories table, B2B fields to products table, foreign keys, and RLS policies
-- Timestamp: 2026-02-12 18:35:05 UTC
-- Author: B2B Platform

-- =============================================================================
-- SECTION 1: Create Categories Table
-- =============================================================================

-- Create enum for unit of measure if not exists
DO $$ BEGIN
    CREATE TYPE product_unit_of_measure AS ENUM ('piece', 'box', 'pallet', 'kg', 'liter', 'meter', 'set', 'dozen', 'case');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- Create storage conditions type if not exists
DO $$ BEGIN
    CREATE TYPE storage_condition AS ENUM ('ambient', 'refrigerated', 'frozen', 'dry', 'humid');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- Create categories table
CREATE TABLE IF NOT EXISTS categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL,
    slug VARCHAR(100) NOT NULL UNIQUE,
    description TEXT,
    parent_id UUID REFERENCES categories(id) ON DELETE SET NULL ON UPDATE CASCADE,
    image_url VARCHAR(500),
    sort_order INTEGER DEFAULT 0,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create index on parent_id for hierarchical queries
CREATE INDEX IF NOT EXISTS idx_categories_parent_id ON categories(parent_id);

-- Create index on slug for URL lookups
CREATE INDEX IF NOT EXISTS idx_categories_slug ON categories(slug);

-- Create index on is_active for filtering
CREATE INDEX IF NOT EXISTS idx_categories_is_active ON categories(is_active);

-- =============================================================================
-- SECTION 2: Add B2B Fields to Products Table
-- =============================================================================

-- Add barcode field (GTIN/EAN/UPC)
ALTER TABLE products ADD COLUMN IF NOT EXISTS barcode VARCHAR(100);
ALTER TABLE products ADD CONSTRAINT IF NOT EXISTS products_barcode_unique UNIQUE (barcode);

-- Add unit_of_measure field
ALTER TABLE products ADD COLUMN IF NOT EXISTS unit_of_measure VARCHAR(20) DEFAULT 'piece';

-- Add pack_size field
ALTER TABLE products ADD COLUMN IF NOT EXISTS pack_size INTEGER DEFAULT 1;

-- Add origin_country field
ALTER TABLE products ADD COLUMN IF NOT EXISTS origin_country VARCHAR(100);

-- Add hs_code field (Harmonized System code for customs)
ALTER TABLE products ADD COLUMN IF NOT EXISTS hs_code VARCHAR(20);

-- Add vat_rate field
ALTER TABLE products ADD COLUMN IF NOT EXISTS vat_rate DECIMAL(5,2);

-- Add currency field
ALTER TABLE products ADD COLUMN IF NOT EXISTS currency VARCHAR(3) DEFAULT 'USD';

-- Add expiry_date field
ALTER TABLE products ADD COLUMN IF NOT EXISTS expiry_date DATE;

-- Add storage_conditions field
ALTER TABLE products ADD COLUMN IF NOT EXISTS storage_conditions VARCHAR(100);

-- Add specifications field (JSONB for technical specs)
ALTER TABLE products ADD COLUMN IF NOT EXISTS specifications JSONB DEFAULT '{}'::jsonb;

-- Add seo_title field
ALTER TABLE products ADD COLUMN IF NOT EXISTS seo_title VARCHAR(255);

-- Add seo_description field
ALTER TABLE products ADD COLUMN IF NOT EXISTS seo_description VARCHAR(500);

-- =============================================================================
-- SECTION 3: Add Foreign Key Constraint for Category
-- =============================================================================

-- Add category_id foreign key constraint if products table exists and column exists
DO $$ 
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'products' AND column_name = 'category_id') THEN
        ALTER TABLE products 
        ADD CONSTRAINT IF NOT EXISTS products_category_id_fkey 
        FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
END $$;

-- Create index on category_id for foreign key performance
CREATE INDEX IF NOT EXISTS idx_products_category_id ON products(category_id);

-- =============================================================================
-- SECTION 4: Create Row Level Security (RLS) Policies
-- =============================================================================

-- Enable RLS on products table if not already enabled
ALTER TABLE products ENABLE ROW LEVEL SECURITY;

-- Enable RLS on categories table if not already enabled
ALTER TABLE categories ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- Products Table Policies
-- -----------------------------------------------------------------------------

-- Policy 1: Public read access for active products
-- Allows any authenticated user to view products that are active
CREATE POLICY IF NOT EXISTS "Allow public read access to active products" ON products
    FOR SELECT
    USING (
        is_active = true
    );

-- Policy 2: Businesses can insert their own products
-- Requires business_id column to exist
DO $$ 
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'products' AND column_name = 'business_id') THEN
        CREATE POLICY IF NOT EXISTS "Businesses can insert their own products" ON products
            FOR INSERT
            WITH CHECK (
                auth.uid() = business_id OR 
                EXISTS (SELECT 1 FROM businesses WHERE id = business_id AND owner_id = auth.uid())
            );
    END IF;
END $$;

-- Policy 3: Businesses can update their own products
DO $$ 
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'products' AND column_name = 'business_id') THEN
        CREATE POLICY IF NOT EXISTS "Businesses can update their own products" ON products
            FOR UPDATE
            USING (
                auth.uid() = business_id OR 
                EXISTS (SELECT 1 FROM businesses WHERE id = business_id AND owner_id = auth.uid())
            );
    END IF;
END $$;

-- Policy 4: Admins have full access
-- This assumes there's an admin role or user with elevated privileges
CREATE POLICY IF NOT EXISTS "Admins have full access to products" ON products
    FOR ALL
    USING (
        EXISTS (
            SELECT 1 FROM user_roles
            WHERE user_roles.user_id = auth.uid()
            AND user_roles.role = 'admin'
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM user_roles
            WHERE user_roles.user_id = auth.uid()
            AND user_roles.role = 'admin'
        )
    );

-- -----------------------------------------------------------------------------
-- Categories Table Policies
-- -----------------------------------------------------------------------------

-- Policy 5: Public read access to active categories
CREATE POLICY IF NOT EXISTS "Public read access to active categories" ON categories
    FOR SELECT
    USING (is_active = true);

-- Policy 6: Admins have full access to categories
CREATE POLICY IF NOT EXISTS "Admins have full access to categories" ON categories
    FOR ALL
    USING (
        EXISTS (
            SELECT 1 FROM user_roles
            WHERE user_roles.user_id = auth.uid()
            AND user_roles.role = 'admin'
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM user_roles
            WHERE user_roles.user_id = auth.uid()
            AND user_roles.role = 'admin'
        )
    );

-- =============================================================================
-- SECTION 5: Create Indexes for Performance
-- =============================================================================

-- Index for barcode lookups
CREATE INDEX IF NOT EXISTS idx_products_barcode ON products(barcode);

-- Index for country of origin filtering
CREATE INDEX IF NOT EXISTS idx_products_origin_country ON products(origin_country);

-- Index for HS code filtering (customs/tariff lookups)
CREATE INDEX IF NOT EXISTS idx_products_hs_code ON products(hs_code);

-- Index for currency filtering
CREATE INDEX IF NOT EXISTS idx_products_currency ON products(currency);

-- Index for active filtering
CREATE INDEX IF NOT EXISTS idx_products_is_active ON products(is_active);

-- GIN index for JSONB specifications (enables efficient text search within JSON)
CREATE INDEX IF NOT EXISTS idx_products_specifications ON products USING GIN (specifications);

-- =============================================================================
-- SECTION 6: Add Updated At Trigger Function
-- =============================================================================

-- Create trigger function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Apply trigger to categories table
DROP TRIGGER IF EXISTS update_categories_updated_at ON categories;
CREATE TRIGGER update_categories_updated_at
    BEFORE UPDATE ON categories
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Apply trigger to products table
DROP TRIGGER IF EXISTS update_products_updated_at ON products;
CREATE TRIGGER update_products_updated_at
    BEFORE UPDATE ON products
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- =============================================================================
-- SECTION 7: Seed Default Categories (Optional - Comment out if not needed)
-- =============================================================================

/*
-- Uncomment to seed default B2B categories
INSERT INTO categories (name, slug, description, sort_order, is_active) VALUES
    ('Electronics', 'electronics', 'Electronic devices and components', 1, true),
    ('Industrial Machinery', 'industrial-machinery', 'Heavy machinery and equipment', 2, true),
    ('Raw Materials', 'raw-materials', 'Basic raw materials for manufacturing', 3, true),
    ('Packaging', 'packaging', 'Packaging materials and supplies', 4, true),
    ('Office Supplies', 'office-supplies', 'General office supplies', 5, true),
    ('Safety Equipment', 'safety-equipment', 'Personal protective equipment', 6, true),
    ('Tools & Hardware', 'tools-hardware', 'Tools, hardware, and fasteners', 7, true),
    ('Chemicals', 'chemicals', 'Industrial chemicals and solvents', 8, true),
    ('Textiles', 'textiles', 'Fabrics and textile products', 9, true),
    ('Food & Beverage', 'food-beverage', 'Food products and beverages', 10, true)
ON CONFLICT (slug) DO NOTHING;
*/

-- Migration completed successfully
-- Run this migration with: supabase db push or supabase migration up
