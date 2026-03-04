-- Add SELECT policy on storage.buckets for anon role so listBuckets works
CREATE POLICY "Allow public read access to storage buckets"
ON storage.buckets
FOR SELECT
TO anon, authenticated
USING (public = true);

-- Also add a policy to allow listing all buckets (not just public ones) for authenticated users
CREATE POLICY "Allow authenticated read all buckets"
ON storage.buckets
FOR SELECT
TO authenticated
USING (true);;
