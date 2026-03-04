-- Add a permissive policy for testing
CREATE POLICY " Allow all uploads to products bucket"
ON storage.objects
FOR INSERT
TO public
WITH CHECK (
  bucket_id = 'products'
);

-- Also allow public read
CREATE POLICY "Allow public read all products"
ON storage.objects
FOR SELECT
TO public
USING (bucket_id = 'products');;
