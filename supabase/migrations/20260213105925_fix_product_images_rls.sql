-- Migration: Fix product_images RLS policy
-- Description: Ensures proper RLS policies for product_images table
-- Timestamp: 2026-02-13

-- First, drop existing policies if they exist (to avoid duplicates)
DROP POLICY IF EXISTS "Users can view product images" ON product_images;
DROP POLICY IF EXISTS "Business owners can insert product images" ON product_images;
DROP POLICY IF EXISTS "Business owners can update product images" ON product_images;
DROP POLICY IF EXISTS "Business owners can delete product images" ON product_images;

-- Enable RLS on product_images if not already enabled
ALTER TABLE product_images ENABLE ROW LEVEL SECURITY;

-- Allow everyone to view product images (public product images)
CREATE POLICY "Users can view product images"
  ON product_images FOR SELECT
  USING (true);

-- Allow authenticated users to insert product images for products they own
-- This checks if the user owns the business that owns the product
CREATE POLICY "Business owners can insert product images"
  ON product_images FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM products
      WHERE products.id = product_images.product_id
      AND (
        products.business_id IN (SELECT id FROM businesses WHERE user_id = auth.uid())
        OR EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
      )
    )
  );

-- Allow authenticated users to update product images for products they own
CREATE POLICY "Business owners can update product images"
  ON product_images FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM products
      WHERE products.id = product_images.product_id
      AND (
        products.business_id IN (SELECT id FROM businesses WHERE user_id = auth.uid())
        OR EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
      )
    )
  );

-- Allow authenticated users to delete product images for products they own
CREATE POLICY "Business owners can delete product images"
  ON product_images FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM products
      WHERE products.id = product_images.product_id
      AND (
        products.business_id IN (SELECT id FROM businesses WHERE user_id = auth.uid())
        OR EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
      )
    )
  );

-- Grant appropriate permissions to authenticated users
GRANT SELECT ON product_images TO authenticated;
GRANT INSERT ON product_images TO authenticated;
GRANT UPDATE ON product_images TO authenticated;
GRANT DELETE ON product_images TO authenticated;

-- Grant permissions to anon users for viewing (if needed)
GRANT SELECT ON product_images TO anon;;
