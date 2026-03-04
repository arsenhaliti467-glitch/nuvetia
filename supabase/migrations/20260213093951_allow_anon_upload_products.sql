-- Add policy to allow anonymous (anon key) users to upload to products/public
-- This is needed for testing purposes
CREATE POLICY "Allow anon upload to products public"
ON storage.objects
FOR INSERT
TO public
WITH CHECK (
  bucket_id = 'products' 
  AND (storage.foldername(name))[1] = 'public'
);;
