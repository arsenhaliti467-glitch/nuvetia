# Supabase Setup Guide

This guide provides step-by-step instructions for configuring Supabase for the B2B platform. Follow each section in order to set up storage, database schema, and environment variables.

---

## Table of Contents

1. [Prerequisites](#prerequisites)
2. [Storage Bucket Setup](#1-storage-bucket-setup)
3. [Database Schema Migration](#2-database-schema-migration)
4. [Environment Variables](#3-environment-variables)
5. [Testing the Setup](#4-testing-the-setup)
6. [Product Images Table Schema](#5-product-images-table-schema)
   - [5.1 Table Definition](#51-table-definition)
   - [5.2 RLS Policies for product_images](#52-rls-policies-for-product_images)
   - [5.3 TypeScript Interface](#53-typescript-interface)
7. [Using the Upload API](#6-using-the-upload-api)
   - [6.1 Basic File Upload](#61-basic-file-upload)
   - [6.2 Adding Image with Metadata](#62-adding-image-with-metadata)
   - [6.3 Getting Product Images](#63-getting-product-images)
   - [6.4 Deleting Images](#64-deleting-images)
   - [6.5 Setting Primary Image](#65-setting-primary-image)
   - [6.6 Additional Storage Functions](#66-additional-storage-functions)
8. [Image Import from External URLs](#7-image-import-from-external-urls)
   - [7.1 Single URL Import](#71-single-url-import)
   - [7.2 Bulk URL Import](#72-bulk-url-import)
   - [7.3 Replace Existing Image](#73-replace-existing-image)
   - [7.4 URL Validation](#74-url-validation)
9. [File Validation & Constraints](#8-file-validation--constraints)
   - [8.1 File Size Limits](#81-file-size-limits)
   - [8.2 Allowed File Types](#82-allowed-file-types)
   - [8.3 Path Validation (Security)](#83-path-validation-security)
   - [8.4 Filename Constraints](#84-filename-constraints)
10. [PhotoManager Component](#9-photomanager-component)
    - [9.1 Component Props](#91-component-props)
    - [9.2 Basic Usage](#92-basic-usage)
    - [9.3 Features](#93-features)
    - [9.4 Import Functions Used](#94-import-functions-used)
11. [Storage Folder Structure](#10-storage-folder-structure)
    - [10.1 Path Format](#101-path-format)
    - [10.2 Generated Filename](#102-generated-filename)
    - [10.3 Public Access](#103-public-access)
12. [Error Handling](#11-error-handling)
    - [11.1 File Too Large (413)](#111-file-too-large-413)
    - [11.2 Invalid File Type (415)](#112-invalid-file-type-415)
    - [11.3 Path Traversal Detected](#113-path-traversal-detected)
    - [11.4 Storage Bucket Not Found](#114-storage-bucket-not-found)
    - [11.5 Network Errors for URL Imports](#115-network-errors-for-url-imports)
    - [11.6 CORS Issues](#116-cors-issues)
    - [11.7 General Error Handling Pattern](#117-general-error-handling-pattern)
13. [Troubleshooting](#troubleshooting)

---

## Prerequisites

Before starting, ensure you have:

- A Supabase account with an active project
- Access to the Supabase Dashboard
- Project URL and Anon Key (available in Project Settings → API)
- The migration files located in the `migrations/` directory

---

## 1. Storage Bucket Setup

This section covers setting up the "products" bucket for storing product images.

### 1.1 Create the Products Bucket

1. **Navigate to Storage**
   - Log in to [Supabase Dashboard](https://dashboard.supabase.com)
   - Select your project
   - Click **Storage** in the left sidebar

   ![Storage Dashboard](https://via.placeholder.com/800x400?text=Storage+Dashboard)

2. **Create New Bucket**
   - Click **New Bucket** button (top right)

   ![New Bucket Button](https://via.placeholder.com/400x200?text=New+Bucket+Button)

3. **Configure Bucket Settings**
   - **Bucket name**: Enter `products` (exactly as shown, lowercase)
   - **Public bucket**: Toggle **ON** (enabled)
   - **Enable RLS**: Toggle **ON** (Row Level Security)

   ![Bucket Configuration](https://via.placeholder.com/600x400?text=Bucket+Configuration+Dialog)

4. **Create the Bucket**
   - Click **Create bucket**

   ![Create Bucket Button](https://via.placeholder.com/300x100?text=Create+Bucket)

### 1.2 Add Storage RLS Policies

After creating the bucket, you need to add Row Level Security policies. There are two methods:

#### Method A: Using SQL Editor (Recommended)

1. Navigate to **SQL Editor** in the left sidebar
2. Click **New query**
3. Copy and paste the following SQL:

```sql
-- Migration: Add Storage RLS Policies for Products Bucket
-- Purpose: Enable authenticated uploads and public reads for product images

-- Policy 1: Allow authenticated uploads to products bucket
-- Description: Allows authenticated users to upload images to products/{user_id} folder
create policy "Allow authenticated uploads"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'products' and
  storage.foldername(name) = 'products'
);

-- Policy 2: Public image access for products bucket
-- Description: Allows public read access to view product images
create policy "Public image access"
on storage.objects
for select
to public
using (bucket_id = 'products');

-- Policy 3: Business owners can update/delete their own files
-- Description: Allows file owners to modify their uploaded files
create policy "Business owners can manage their files"
on storage.objects
for all
using (
  bucket_id = 'products' and
  storage.foldername(name) = 'products' and
  auth.uid()::text = (storage.foldername(name))[1]
);

-- Policy 4: Admins have full access
-- Description: Admin users have full access to all files
create policy "Admins have full access"
on storage.objects
for all
to authenticated
using (
  bucket_id = 'products' and
  exists (
    select 1 from user_roles
    where user_roles.user_id = auth.uid()
    and user_roles.role = 'admin'
  )
);
```

4. Click **Run** to execute the SQL

   ![Run SQL Button](https://via.placeholder.com/200x80?text=Run+SQL)

#### Method B: Using Storage Dashboard UI

1. In **Storage** → **products** bucket
2. Click **Policies** tab
3. Add each policy using the UI:

   | Policy Name | Type | Role | Conditions |
   |------------|------|------|------------|
   | Public read access | SELECT | public | bucket_id = 'products' |
   | Authenticated upload | INSERT | authenticated | bucket_id = 'products' AND folder = 'products' |
   | Owner manage files | ALL | authenticated | folder = 'products' AND owner = auth.uid() |
   | Admin full access | ALL | authenticated | bucket_id = 'products' AND user has admin role |

---

## 2. Database Schema Migration

This section sets up the database tables, columns, and RLS policies for B2B functionality.

### 2.1 Run the Migration

1. **Navigate to SQL Editor**
   - In Supabase Dashboard, click **SQL Editor**
   - Click **New query**

2. **Open Migration File**
   - Open the file: `migrations/20260212183505_products_b2b_schema_update.sql`
   - Copy all the SQL content

3. **Paste and Execute**
   - Paste the SQL into the query editor
   - Click **Run** to execute

   ![SQL Editor](https://via.placeholder.com/800x500?text=SQL+Editor+with+Migration)

### 2.2 What the Migration Creates

The migration (`20260212183505_products_b2b_schema_update.sql`) sets up:

#### A. Categories Table
```sql
CREATE TABLE categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL,
    slug VARCHAR(100) NOT NULL UNIQUE,
    description TEXT,
    parent_id UUID REFERENCES categories(id),
    image_url VARCHAR(500),
    sort_order INTEGER DEFAULT 0,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);
```

#### B. B2B Fields Added to Products Table
| Column | Type | Description |
|--------|------|-------------|
| `barcode` | VARCHAR(100) | GTIN/EAN/UPC barcode |
| `unit_of_measure` | VARCHAR(20) | piece, box, pallet, kg, etc. |
| `pack_size` | INTEGER | Items per pack (default: 1) |
| `origin_country` | VARCHAR(100) | Country of origin |
| `hs_code` | VARCHAR(20) | Harmonized System code for customs |
| `vat_rate` | DECIMAL(5,2) | VAT percentage |
| `currency` | VARCHAR(3) | Currency code (default: USD) |
| `expiry_date` | DATE | Product expiration date |
| `storage_conditions` | VARCHAR(100) | ambient, refrigerated, frozen, dry |
| `specifications` | JSONB | Technical specifications |
| `seo_title` | VARCHAR(255) | SEO title tag |
| `seo_description` | VARCHAR(500) | SEO meta description |

#### C. Indexes for Performance
- `idx_categories_parent_id` - Hierarchical category queries
- `idx_categories_slug` - URL lookups
- `idx_products_barcode` - Barcode scanning
- `idx_products_origin_country` - Country filtering
- `idx_products_hs_code` - Customs/tariff lookups
- `idx_products_specifications` - GIN index for JSONB text search

#### D. RLS Policies for Products
| Policy | Access | Condition |
|--------|--------|-----------|
| Public read access | SELECT | is_active = true |
| Businesses insert own | INSERT | business_id = auth.uid() OR owner |
| Businesses update own | UPDATE | business_id = auth.uid() OR owner |
| Admins full access | ALL | user_roles.role = 'admin' |

#### E. RLS Policies for Categories
| Policy | Access | Condition |
|--------|--------|-----------|
| Public read access | SELECT | is_active = true |
| Admins full access | ALL | user_roles.role = 'admin' |

### 2.3 Verify Migration Success

After running the migration:

1. Go to **Table Editor** in the left sidebar
2. Verify these tables exist:
   - [ ] `categories`
   - [ ] `products` (should have new columns)

3. Click on each table to verify columns exist

---

## 3. Environment Variables

Configure your application to connect to Supabase by setting these environment variables.

### 3.1 Required Variables

Create or update a `.env.local` file in your project root:

```bash
# Supabase Configuration
VITE_SUPABASE_URL=https://your-project-id.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key-here

# Optional: Additional API Keys
GEMINI_API_KEY=your-gemini-api-key
VITE_RESEND_API_KEY=your-resend-api-key
```

### 3.2 Where to Find Values

#### Supabase URL
1. Go to **Project Settings** → **General**
2. Copy the **Project URL**

#### Supabase Anon Key
1. Go to **Project Settings** → **API**
2. Copy the **anon** public key under "Project URL and keys"

   ![API Keys Location](https://via.placeholder.com/800x400?text=API+Keys+Location)

### 3.3 Example Configuration

```bash
# Example .env.local
VITE_SUPABASE_URL=https://ofzvaqjdmvoywbbnlqom.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im9menZhcWpkbXZveXdiYm5scW9tIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzA0MzM1NjQsImV4cCI6MjA4NjAwOTU2NH0.wcqSw9p3Iwkj2Rsl_DUOahq2KkcWeY3_6RXMtssCEJY

# External APIs (optional)
GEMINI_API_KEY=AIzaSy...
VITE_RESEND_API_KEY=re_123456789
```

---

## 4. Testing the Setup

Verify that all components are properly configured.

### 4.1 Test Storage Bucket

**Objective**: Verify the products bucket is accessible

1. **Check Bucket Exists**
   ```
   Navigate: Storage → Products bucket should be visible
   Expected: Bucket named "products" is listed
   ```

2. **Test Public Read Access**
   ```bash
   # Upload a test image via dashboard, then access via URL:
   https://[PROJECT_ID].supabase.co/storage/v1/object/public/products/test-image.jpg
   Expected: Image loads in browser
   ```

3. **Test Authenticated Upload**
   ```typescript
   // Test code (in browser console):
   const { data, error } = await supabase.storage
     .from('products')
     .upload('test/my-image.jpg', file);
   Expected: Upload succeeds with authenticated user
   ```

### 4.2 Test Database Schema

**Objective**: Verify tables and columns exist

1. **Check Categories Table**
   ```sql
   -- Run in SQL Editor:
   SELECT * FROM categories LIMIT 5;
   Expected: Query runs without error, returns columns: id, name, slug, etc.
   ```

2. **Check Products Columns**
   ```sql
   -- Run in SQL Editor:
   SELECT column_name, data_type 
   FROM information_schema.columns 
   WHERE table_name = 'products' 
   AND column_name IN ('barcode', 'unit_of_measure', 'hs_code');
   Expected: All columns listed
   ```

3. **Check Indexes**
   ```sql
   -- Run in SQL Editor:
   SELECT indexname FROM pg_indexes WHERE tablename = 'products';
   Expected: idx_products_barcode, idx_products_origin_country, etc.
   ```

### 4.3 Test RLS Policies

**Objective**: Verify security policies work

1. **Test Public Read (No Auth)**
   ```sql
   SELECT * FROM products WHERE is_active = true LIMIT 1;
   Expected: Returns active products
   ```

2. **Test Authenticated Insert**
   ```typescript
   // With authenticated user:
   const { data, error } = await supabase
     .from('products')
     .insert({ name: 'Test Product', price: 99.99 });
   Expected: Succeeds for business owner
   ```

3. **Test Unauthorized Access**
   ```sql
   -- As non-admin user:
   SELECT * FROM user_roles;
   Expected: Permission denied or empty result
   ```

### 4.4 Automated Test Script

Run the existing test file:

```bash
# Run Supabase tests
npx tsx test-supabase.ts

# Run storage validation
npx tsx test-storage-validation.ts
```

Expected output:
```
✅ Storage bucket exists
✅ Bucket is public
✅ RLS policies applied
✅ Database tables created
✅ RLS policies active
✅ All tests passed
```

---

## Troubleshooting

### Common Issues

#### Issue: "Bucket not found" Error

**Cause**: Bucket name mismatch or RLS policy blocking access

**Solution**:
1. Verify bucket name is exactly `products` (lowercase)
2. Check RLS policies exist for the bucket
3. Ensure you're authenticated for write operations

#### Issue: "Column doesn't exist" Error

**Cause**: Migration not run or migration failed silently

**Solution**:
1. Check migration history: **Database** → **Migrations**
2. Re-run the migration in SQL Editor
3. Verify tables in **Table Editor**

#### Issue: Permission Denied on Insert

**Cause**: Missing INSERT policy or not authenticated

**Solution**:
1. Verify you're logged in (check `supabase.auth.getSession()`)
2. Check INSERT policies exist for the table
3. Verify user has required role (business owner/admin)

#### Issue: Images Not Loading

**Cause**: Bucket not public or RLS blocking SELECT

**Solution**:
1. Verify bucket is set to **Public**
2. Check Public read policy exists for storage.objects
3. Verify file path is correct in URL

### Getting Help

- **Supabase Documentation**: https://supabase.com/docs
- **Supabase Discord**: https://discord.supabase.com
- **Project Issues**: Check existing GitHub issues

---

## 5. Product Images Table Schema

The `product_images` table stores multiple images per product with metadata like alt text, sort order, and primary image designation.

### 5.1 Table Definition

```sql
-- Product Images Table (stores multiple images per product)
CREATE TABLE product_images (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  image_url TEXT NOT NULL,
  alt_text TEXT,
  sort_order INTEGER DEFAULT 0,
  is_primary BOOLEAN DEFAULT FALSE,
  file_size INTEGER,
  file_type TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX idx_product_images_product_id ON product_images(product_id);
CREATE INDEX idx_product_images_sort_order ON product_images(sort_order);
```

### 5.2 RLS Policies for product_images

```sql
-- Enable Row Level Security
ALTER TABLE product_images ENABLE ROW LEVEL SECURITY;

-- Anyone can view product images
CREATE POLICY "Users can view product images" ON product_images FOR SELECT USING (true);

-- Business owners can insert images for their products
CREATE POLICY "Business owners can insert product images" ON product_images FOR INSERT WITH CHECK (
  EXISTS (SELECT 1 FROM products WHERE id = product_id AND owner_id = auth.uid())
  OR auth.jwt() ->> 'role' = 'admin'
);

-- Business owners can update their product images
CREATE POLICY "Business owners can update product images" ON product_images FOR UPDATE USING (
  EXISTS (SELECT 1 FROM products WHERE id = product_id AND owner_id = auth.uid())
  OR auth.jwt() ->> 'role' = 'admin'
);

-- Business owners can delete their product images
CREATE POLICY "Business owners can delete product images" ON product_images FOR DELETE USING (
  EXISTS (SELECT 1 FROM products WHERE id = product_id AND owner_id = auth.uid())
  OR auth.jwt() ->> 'role' = 'admin'
);
```

### 5.3 TypeScript Interface

```typescript
// From types/supabase.ts
export interface ProductImage {
  id: string;
  product_id: string;
  image_url: string;
  alt_text: string | null;
  sort_order: number;
  is_primary: boolean;
  file_size: number | null;
  file_type: string | null;
  created_at: string;
  updated_at: string;
}
```

---

## 6. Using the Upload API

The image upload system provides several functions in [`lib/products.ts`](lib/products.ts) and [`lib/storage-upload.ts`](lib/storage-upload.ts).

### 6.1 Basic File Upload

Upload a file directly to Supabase Storage using [`uploadProductImage()`](lib/storage-upload.ts:44):

```typescript
import { uploadProductImage } from '../lib/storage-upload';

// Simple upload
const result = await uploadProductImage(file, 'my-image.jpg');

if (result.success) {
  console.log('Uploaded to:', result.url);
} else {
  console.error('Upload failed:', result.error);
}

// Upload to custom bucket
const result = await uploadProductImage(file, 'custom-folder/image.png', 'my-bucket');
```

### 6.2 Adding Image with Metadata

Add an image to the database with full metadata using [`addProductImage()`](lib/products.ts:201):

```typescript
import { addProductImage } from '../lib/products';

const newImage = await addProductImage(productId, file, {
  alt_text: 'Product front view',
  sort_order: 0,
  is_primary: true
});

console.log('Created image:', newImage.id);
```

**Parameters:**
| Parameter | Type | Description |
|-----------|------|-------------|
| `productId` | `string` (UUID) | The product ID to associate with the image |
| `file` | `File` | The image file to upload |
| `options.alt_text` | `string?` | Alternative text for accessibility |
| `options.sort_order` | `number?` | Display order (lower = first) |
| `options.is_primary` | `boolean?` | Set as the primary product image |

### 6.3 Getting Product Images

Retrieve all images for a product using [`getProductImages()`](lib/products.ts:272):

```typescript
import { getProductImages } from '../lib/products';

const images = await getProductImages(productId);

// Images are sorted by sort_order
images.forEach((img, index) => {
  console.log(`${index + 1}. ${img.is_primary ? '★ ' : ''}${img.image_url}`);
});
```

### 6.4 Deleting Images

Remove an image from storage and database using [`removeProductImage()`](lib/products.ts:353):

```typescript
import { removeProductImage } from '../lib/products';

const success = await removeProductImage(imageId);

if (success) {
  console.log('Image deleted successfully');
}
```

### 6.5 Setting Primary Image

Set an image as the primary (featured) image using [`setPrimaryImage()`](lib/products.ts:481):

```typescript
import { setPrimaryImage } from '../lib/products';

const updatedImage = await setPrimaryImage(imageId);
console.log('New primary image:', updatedImage.image_url);
```

This will automatically unset `is_primary` on all other images for the same product.

### 6.6 Additional Storage Functions

From [`lib/storage-upload.ts`](lib/storage-upload.ts):

```typescript
import { 
  deleteProductImage, 
  listProductImages,
  prepareUploadPath 
} from '../lib/storage-upload';

// Delete file from storage only (not from database)
await deleteProductImage('products/public/image.jpg');

// List all files in a directory
const result = await listProductImages('products/public/');
if (result.success) {
  console.log(result.files);
}

// Validate path before upload
const validation = prepareUploadPath('my-image.jpg');
if (!validation.success) {
  console.error(validation.error);
}
```

---

## 7. Image Import from External URLs

Import images from external URLs using [`lib/image-import.ts`](lib/image-import.ts).

### 7.1 Single URL Import

Import a single image from a URL using [`importImageFromUrl()`](lib/image-import.ts:133):

```typescript
import { importImageFromUrl } from '../lib/image-import';

const image = await importImageFromUrl(
  'https://example.com/product-image.jpg',
  productId,
  {
    altText: 'Imported product photo',
    isPrimary: true
  }
);

console.log('Imported:', image.image_url);
```

**Parameters:**
| Parameter | Type | Description |
|-----------|------|-------------|
| `imageUrl` | `string` | The external URL of the image |
| `productId` | `string` (UUID) | Product ID to associate |
| `options.altText` | `string?` | Alt text for the image |
| `options.isPrimary` | `boolean?` | Set as primary image |
| `options.sortOrder` | `number?` | Sort order |

### 7.2 Bulk URL Import

Import multiple images at once using [`bulkImportImages()`](lib/image-import.ts:283):

```typescript
import { bulkImportImages } from '../lib/image-import';

const urls = [
  'https://example.com/image1.jpg',
  'https://example.com/image2.png',
  'https://example.com/image3.webp'
];

const result = await bulkImportImages(urls, productId);

console.log(`Imported: ${result.successful}/${result.total}`);

if (result.failed > 0) {
  console.log('Errors:', result.errors);
}
```

**Returns:**
```typescript
interface BulkImportResult {
  total: number;
  successful: number;
  failed: number;
  images: ProductImage[];
  errors: Array<{ url: string; error: string }>;
}
```

### 7.3 Replace Existing Image

Replace an existing image with a new file or URL using [`reuploadExistingImage()`](lib/image-import.ts:334):

```typescript
import { reuploadExistingImage } from '../lib/image-import';

// Replace with a new file
const updated = await reuploadExistingImage(existingImageId, newFile);

// Replace with a new URL
const updated = await reuploadExistingImage(
  existingImageId, 
  'https://example.com/new-image.jpg',
  { altText: 'Updated description' }
);
```

### 7.4 URL Validation

Validate an image URL before importing using [`validateImageUrl()`](lib/image-import.ts:469):

```typescript
import { validateImageUrl } from '../lib/image-import';

const validation = await validateImageUrl('https://example.com/image.jpg');

if (validation.valid && validation.accessible) {
  console.log('Content-Type:', validation.contentType);
  console.log('File Size:', validation.fileSize, 'bytes');
} else {
  console.error('Validation failed:', validation.error);
}
```

**Returns:**
```typescript
{
  valid: boolean;           // URL is properly formatted
  accessible: boolean;      // URL is reachable
  contentType?: string;     // e.g., "image/jpeg"
  fileSize?: number;        // Size in bytes
  error?: string;           // Error message if invalid
}
```

---

## 8. File Validation & Constraints

The system enforces strict validation rules to ensure security and performance.

### 8.1 File Size Limits

| Constraint | Value | Source |
|------------|-------|--------|
| Maximum file size | **5MB** (5,242,880 bytes) | [`lib/storage-validation.ts:87`](lib/storage-validation.ts:87) |

```typescript
// Validation is automatic in upload functions
const maxSizeInBytes = 5 * 1024 * 1024; // 5MB
if (file.size > maxSizeInBytes) {
  throw new Error('File size exceeds maximum allowed size of 5MB');
}
```

### 8.2 Allowed File Types

| MIME Type | Extension | Description |
|-----------|-----------|-------------|
| `image/jpeg` | .jpg, .jpeg | JPEG images |
| `image/png` | .png | PNG images |
| `image/webp` | .webp | WebP images |
| `image/gif` | .gif | GIF images |

Source: [`lib/image-import.ts:20`](lib/image-import.ts:20), [`lib/storage-validation.ts:45`](lib/storage-validation.ts:45)

```typescript
const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

// Validate file type
if (!file.type.startsWith('image/')) {
  throw new Error('File must be an image type');
}
```

### 8.3 Path Validation (Security)

The system prevents path traversal attacks and validates file paths.

**Rules enforced by** [`validateStoragePath()`](lib/storage-validation.ts:13):

| Rule | Description | Example Attack |
|------|-------------|----------------|
| No path traversal | Blocks `..` or `./` | `../../../etc/passwd` |
| No absolute paths | Blocks paths starting with `/` | `/etc/passwd` |
| No Windows paths | Blocks `C:` drives | `C:\\Windows\\system32` |
| No null bytes | Blocks `\0` in paths | `image.jpg\0.exe` |
| Valid extensions | Only allowed extensions | `image.txt` |
| Max filename length | 255 characters max | Very long filename |

```typescript
import { validateAndStandardizePath, safeValidatePath } from '../lib/storage-validation';

// Throws on invalid paths
const path = validateAndStandardizePath('my-image.jpg');
// Returns: products/public/my-image.jpg

// Safe validation returns result object
const result = safeValidatePath('../../../etc/passwd');
if (!result.success) {
  console.error(result.error); // "Path traversal detected..."
}
```

### 8.4 Filename Constraints

| Constraint | Limit |
|------------|-------|
| Maximum length | 255 characters |
| Allowed characters | a-z, A-Z, 0-9, hyphen (-), underscore (_) |
| Required extension | .jpg, .jpeg, .png, .webp, .gif |

---

## 9. PhotoManager Component

The [`PhotoManager`](components/PhotoManager.tsx:22) is a React component that provides a complete UI for managing product images.

### 9.1 Component Props

```typescript
interface PhotoManagerProps {
  productId: string;                                    // Required: Product UUID
  onPrimaryImageChange?: (imageUrl: string) => void;   // Optional: Callback when primary changes
}
```

### 9.2 Basic Usage

```tsx
import { PhotoManager } from '../components/PhotoManager';

function ProductForm() {
  const [primaryImage, setPrimaryImage] = useState('');

  return (
    <div>
      <h2>Product Images</h2>
      <PhotoManager 
        productId="uuid-here"
        onPrimaryImageChange={(url) => setPrimaryImage(url)}
      />
    </div>
  );
}
```

### 9.3 Features

The PhotoManager component provides:

| Feature | Description |
|---------|-------------|
| **Drag-and-drop upload** | Drag files directly onto the upload area |
| **File browser** | Click to select files from your computer |
| **URL import** | Import images from external URLs |
| **Bulk URL import** | Paste multiple URLs (one per line) |
| **Image preview** | Preview before uploading |
| **Set primary** | Mark an image as the primary product image |
| **Delete images** | Remove images with confirmation |
| **Edit alt text** | Click to edit image descriptions |
| **URL validation** | Validate URLs before importing |

### 9.4 Import Functions Used

The component internally uses:

```typescript
// From lib/products.ts
import { 
  addProductImage,    // Upload file + create DB record
  getProductImages,   // Fetch all product images
  removeProductImage, // Delete image + storage file
  setPrimaryImage,    // Set as primary
  updateProductImage  // Update alt text, etc.
} from '../lib/products';

// From lib/image-import.ts
import { 
  importImageFromUrl,  // Import single URL
  bulkImportImages,   // Bulk URL import
  quickImportFromUrl, // Simple import wrapper
  validateImageUrl     // Pre-import validation
} from '../lib/image-import';
```

---

## 10. Storage Folder Structure

Product images are stored in Supabase Storage with a structured folder layout.

### 10.1 Path Format

```
products/{productId}/{timestamp}-{random}.{extension}
```

**Example:**
```
products/abc123-def456/1707745600000-a3f2b1.jpg
products/abc123-def456/1707745601000-c9d8e7.png
```

### 10.2 Generated Filename

From [`lib/image-import.ts:99`](lib/image-import.ts:99):

```typescript
function generateUniqueFilename(productId: string, mimeType: string): string {
  const timestamp = Date.now();
  const randomSuffix = Math.random().toString(36).substring(2, 8);
  const extension = getExtensionFromMimeType(mimeType); // jpg, png, webp, gif
  return `${productId}/${timestamp}-${randomSuffix}.${extension}`;
}
```

### 10.3 Public Access

All product images are stored in the **public** `products` bucket, making them accessible via:

```
https://[PROJECT_ID].supabase.co/storage/v1/object/public/products/{path}
```

Example:
```
https://ofzvaqjdmvoywbbnlqom.supabase.co/storage/v1/object/public/products/abc123-def456/1707745600000-a3f2b1.jpg
```

---

## 11. Error Handling

The image upload system provides detailed error messages for common failure scenarios.

### 11.1 File Too Large (413)

**Error:** `File size exceeds maximum allowed size of 5MB`

**Solution:** Compress the image or reduce its dimensions before uploading.

```typescript
// Client-side check before upload
const MAX_SIZE = 5 * 1024 * 1024;
if (file.size > MAX_SIZE) {
  alert('Please select an image under 5MB');
}
```

### 11.2 Invalid File Type (415)

**Error:** `File must be an image type` or `Lloji i skedarit "application/pdf" nuk mbështetet`

**Solution:** Convert the file to a supported format (JPEG, PNG, WebP, or GIF).

```typescript
const validTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
if (!validTypes.includes(file.type)) {
  alert('Please select a JPEG, PNG, WebP, or GIF image');
}
```

### 11.3 Path Traversal Detected

**Error:** `Path traversal detected: invalid path components found`

**Solution:** Use only the filename, not a path. The system automatically adds the `products/public/` prefix.

```typescript
// Bad
uploadProductImage(file, '../../../etc/passwd');

// Good
uploadProductImage(file, 'my-image.jpg');
```

### 11.4 Storage Bucket Not Found

**Error:** `Storage bucket 'products' not found` or `bucket not found`

**Solution:** Create the bucket in Supabase Dashboard:
1. Go to **Storage** -> **New Bucket**
2. Name: `products`
3. Enable **Public**
4. Enable **RLS**
5. Add RLS policies (see Section 1.2)

### 11.5 Network Errors for URL Imports

**Error:** `Qasja në URL u refuzua` (Access to URL denied)

**Causes:**
- CORS restrictions on the external server
- Authentication required to access the URL
- URL is invalid or returns 404

**Solution:**
1. Use `validateImageUrl()` to check accessibility
2. Ensure the external server allows CORS
3. Download the image locally first, then upload

```typescript
// Check URL accessibility first
const validation = await validateImageUrl(url);
if (!validation.accessible) {
  console.error('URL not accessible:', validation.error);
}
```

### 11.6 CORS Issues

**Error:** `Qasja në URL u refuzua. Mund të ketë kufizime CORS ose autentikimi kërkohet.`

**Solution:**
1. Download the image server-side using a proxy
2. Use a different image hosting service
3. Ask the image provider to enable CORS for your domain

### 11.7 General Error Handling Pattern

```typescript
import { addProductImage } from '../lib/products';

try {
  const image = await addProductImage(productId, file, { alt_text: 'My image' });
  console.log('Success:', image.id);
} catch (error: any) {
  // Handle specific error types
  if (error.message.includes('bucket')) {
    console.error('Storage not configured. Contact admin.');
  } else if (error.message.includes('size')) {
    console.error('File too large. Max 5MB.');
  } else if (error.message.includes('type')) {
    console.error('Invalid file type.');
  } else {
    console.error('Upload failed:', error.message);
  }
}
```

---

## Quick Reference

### SQL Commands

```sql
-- Check all tables
SELECT table_name FROM information_schema.tables 
WHERE table_schema = 'public';

-- Check RLS policies on a table
SELECT * FROM pg_policies WHERE tablename = 'products';

-- Check storage policies
SELECT * FROM storage.policies;

-- View migration history
SELECT * FROM supabase_migrations.schema_migrations;
```

### Environment Variables Checklist

| Variable | Required | Description |
|----------|----------|-------------|
| `VITE_SUPABASE_URL` | ✅ Yes | Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | ✅ Yes | Anonymous public key |
| `GEMINI_API_KEY` | ❌ Optional | For AI features |
| `VITE_RESEND_API_KEY` | ❌ Optional | For email notifications |

---

## Next Steps

After completing setup:

1. ✅ Storage bucket configured
2. ✅ Database schema migrated
3. ✅ Environment variables set
4. → [Run the test suite](#44-automated-test-script)
5. → [Configure authentication providers](https://supabase.com/docs/guides/auth)
6. → [Set up edge functions](https://supabase.com/docs/guides/functions)

---

**Last Updated**: 2026-02-12  
**Migration Version**: 20260212183505
