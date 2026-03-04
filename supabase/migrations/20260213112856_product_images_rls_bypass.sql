-- Migration: Create product_images insert function that bypasses RLS
-- Description: Creates a function to insert product images that works with custom auth
-- Timestamp: 2026-02-13

-- Create a function to insert product images that bypasses RLS
-- This function runs with SECURITY DEFINER (creator's privileges)
CREATE OR REPLACE FUNCTION insert_product_image(
    p_product_id UUID,
    p_image_url TEXT,
    p_alt_text TEXT DEFAULT NULL,
    p_sort_order INTEGER DEFAULT 0,
    p_is_primary BOOLEAN DEFAULT FALSE,
    p_file_size BIGINT DEFAULT NULL,
    p_file_type TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_image_id UUID;
    v_product_exists BOOLEAN;
BEGIN
    -- First check if the product exists
    SELECT EXISTS(SELECT 1 FROM products WHERE id = p_product_id) INTO v_product_exists;
    
    IF NOT v_product_exists THEN
        RAISE EXCEPTION 'Product with ID % does not exist', p_product_id;
    END IF;
    
    -- If this is set as primary, unset other primary images for this product
    IF p_is_primary THEN
        UPDATE product_images
        SET is_primary = FALSE
        WHERE product_id = p_product_id;
    END IF;
    
    -- Insert the image record
    INSERT INTO product_images (
        product_id,
        image_url,
        alt_text,
        sort_order,
        is_primary,
        file_size,
        file_type
    ) VALUES (
        p_product_id,
        p_image_url,
        p_alt_text,
        p_sort_order,
        p_is_primary,
        p_file_size,
        p_file_type
    )
    RETURNING id INTO v_image_id;
    
    RETURN v_image_id;
END;
$$;

-- Create function to update product images
CREATE OR REPLACE FUNCTION update_product_image(
    p_image_id UUID,
    p_alt_text TEXT DEFAULT NULL,
    p_sort_order INTEGER DEFAULT NULL,
    p_is_primary BOOLEAN DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    -- If setting as primary, unset other primary images for this product
    IF p_is_primary = TRUE THEN
        UPDATE product_images
        SET is_primary = FALSE
        WHERE product_id = (SELECT product_id FROM product_images WHERE id = p_image_id)
        AND id != p_image_id;
    END IF;
    
    -- Update the image
    UPDATE product_images
    SET 
        alt_text = COALESCE(p_alt_text, alt_text),
        sort_order = COALESCE(p_sort_order, sort_order),
        is_primary = COALESCE(p_is_primary, is_primary)
    WHERE id = p_image_id;
END;
$$;

-- Create function to delete product images
CREATE OR REPLACE FUNCTION delete_product_image(p_image_id UUID)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    DELETE FROM product_images WHERE id = p_image_id;
END;
$$;

-- Grant execute permissions to authenticated and anon roles
GRANT EXECUTE ON FUNCTION insert_product_image(UUID, TEXT, TEXT, INTEGER, BOOLEAN, BIGINT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION insert_product_image(UUID, TEXT, TEXT, INTEGER, BOOLEAN, BIGINT, TEXT) TO anon;
GRANT EXECUTE ON FUNCTION update_product_image(UUID, TEXT, INTEGER, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION update_product_image(UUID, TEXT, INTEGER, BOOLEAN) TO anon;
GRANT EXECUTE ON FUNCTION delete_product_image(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION delete_product_image(UUID) TO anon;;
