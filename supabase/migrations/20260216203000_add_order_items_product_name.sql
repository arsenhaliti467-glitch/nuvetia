-- Ensure order_items has a product name snapshot column used by admin orders UI.
ALTER TABLE public.order_items
ADD COLUMN IF NOT EXISTS product_name VARCHAR(255);

-- Backfill missing snapshots from current product names.
UPDATE public.order_items oi
SET product_name = p.name
FROM public.products p
WHERE oi.product_id = p.id
  AND (oi.product_name IS NULL OR btrim(oi.product_name) = '');
