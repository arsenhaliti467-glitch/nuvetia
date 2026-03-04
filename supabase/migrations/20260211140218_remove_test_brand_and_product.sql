-- Remove test product and Test Brand
-- First delete the test product
DELETE FROM products WHERE sku = 'TEST-1770733840475';

-- Then delete the Test Brand
DELETE FROM brands WHERE slug = 'test-brand';;
