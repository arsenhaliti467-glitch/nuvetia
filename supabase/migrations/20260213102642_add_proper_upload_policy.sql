-- Remove the overly permissive test policies
DROP POLICY IF EXISTS " Allow all uploads to products bucket" ON storage.objects;
DROP POLICY IF EXISTS "Allow public read all products" ON storage.objects;

-- Add a proper policy that allows anonymous uploads to the products bucket
-- with file type restrictions
CREATE POLICY "Anonymous upload to products"
ON storage.objects
FOR INSERT
TO public
WITH CHECK (
  bucket_id = 'products' 
  AND lower(storage.extension(name)) IN ('jpg', 'jpeg', 'png', 'webp', 'gif')
);

-- Allow public read access to all product images
CREATE POLICY "Public read products"
ON storage.objects
FOR SELECT
TO public
USING (bucket_id = 'products');;
