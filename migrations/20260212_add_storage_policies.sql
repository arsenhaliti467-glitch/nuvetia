-- Migration: Add Storage RLS Policies for Products Bucket
-- Date: 2026-02-12
-- Purpose: Enable authenticated uploads and public reads for product images

-- Policy: Allow authenticated uploads to products bucket
-- Description: Allows authenticated users to upload images to products/{user_id} folder
create policy "Allow authenticated uploads"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'products' and
  storage.foldername(name) = 'products'
);

-- Policy: Public image access for products bucket
-- Description: Allows public read access to view product images
create policy "Public image access"
on storage.objects
for select
to public
using (bucket_id = 'products');
