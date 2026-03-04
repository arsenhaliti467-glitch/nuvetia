# Photo Upload and Management Feature Design

## Executive Summary

This document outlines the architectural design for enhancing the photo upload and management functionality for products in the B2B e-commerce application. The design builds upon the existing implementation while adding support for multiple images per product, improved UI components, and better image management capabilities.

---

## 1. Current State Analysis

### 1.1 Database Schema

**Current Implementation:**
- Products table has a single `image_url` field (VARCHAR 500)
- Located in [`supabase-schema.sql`](supabase-schema.sql:129)

```sql
image_url VARCHAR(500),
```

**Limitations:**
- Only supports one image per product
- No image metadata (alt text, sort order, etc.)
- No image status tracking

### 1.2 Existing Image Functions

Located in [`lib/products.ts`](lib/products.ts:17-122):

| Function | Purpose | Status |
|----------|---------|--------|
| `ensureProductsBucketExists()` | Creates 'products' storage bucket | ✅ Working |
| `uploadProductImage(file, productId?)` | Uploads image to Supabase Storage | ✅ Working |
| `deleteProductImage(imageUrl)` | Deletes image from storage | ✅ Working |

**Current Upload Flow:**
1. Sanitize filename
2. Generate unique filename with timestamp
3. Upload to 'products' bucket
4. Return public URL

### 1.3 Current UI Implementation

Located in [`pages/AdminInventory.tsx`](pages/AdminInventory.tsx):

**Add Product Modal:**
- File input with image preview
- File validation (type, size)
- Upload on form submit
- Preview cleared on modal close

**Edit Product Modal:**
- Shows existing image or placeholder
- Replace image functionality
- Preview before upload
- Clear image button

### 1.4 Type Definitions

**Product Interface** in [`types/supabase.ts`](types/supabase.ts:90-117):
```typescript
export interface Product {
  id: string;
  sku: string;
  name: string;
  // ... other fields
  image_url: string | null;  // Single image URL
  // ...
}
```

**LocalProduct Interface** in [`lib/products.ts`](lib/products.ts:129-141):
```typescript
export interface LocalProduct {
  id: string;
  barcode: string;
  name: string;
  brand: string;
  price: number;
  stock: number;
  lowStockThreshold: number;
  image?: string;  // Maps to image_url
  description?: string;
  is_active?: boolean;
  is_featured?: boolean;
}
```

---

## 2. Proposed Architecture

### 2.1 Database Schema Changes

#### Option A: Multiple Images via Junction Table (Recommended)

Create a new `product_images` table for multiple images per product:

```sql
-- Product Images Table
CREATE TABLE product_images (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id UUID REFERENCES products(id) ON DELETE CASCADE NOT NULL,
    image_url VARCHAR(500) NOT NULL,
    alt_text VARCHAR(255),
    sort_order INTEGER DEFAULT 0,
    is_primary BOOLEAN DEFAULT false,
    file_size INTEGER,
    file_type VARCHAR(50),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    CONSTRAINT unique_primary_image UNIQUE (product_id, is_primary) 
      WHERE (is_primary = true)
);

-- Index for efficient queries
CREATE INDEX idx_product_images_product_id ON product_images(product_id);
CREATE INDEX idx_product_images_sort_order ON product_images(product_id, sort_order);

-- Enable RLS
ALTER TABLE product_images ENABLE ROW LEVEL SECURITY;

-- RLS Policies
CREATE POLICY "Everyone can view product images" ON product_images
    FOR SELECT USING (true);

CREATE POLICY "Admins can manage product images" ON product_images
    FOR ALL USING (
        EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
    );
```

**Benefits:**
- Multiple images per product
- Sort order control
- Primary image designation
- Image metadata storage
- Maintains backward compatibility with existing `image_url` field

#### Option B: JSON Array in Products Table (Alternative)

Store images as JSON array in products table:

```sql
ALTER TABLE products ADD COLUMN images JSONB DEFAULT '[]';
```

**JSON Structure:**
```json
[
  {
    "url": "https://...",
    "alt": "Product main image",
    "is_primary": true,
    "sort_order": 0
  }
]
```

**Benefits:**
- Simpler schema
- No joins required
- Easier migration

**Recommendation:** Option A is recommended for better data integrity, query performance, and future extensibility.

### 2.2 Supabase Storage Structure

**Current Bucket Structure:**
```
products/
├── {timestamp}-{filename}.jpg
├── {productId}/
│   └── {timestamp}-{filename}.jpg
```

**Proposed Bucket Structure:**
```
products/
├── {productId}/
│   ├── original/
│   │   └── {uuid}-{filename}.jpg
│   ├── thumbnail/
│   │   └── {uuid}-{filename}.jpg
│   └── medium/
│       └── {uuid}-{filename}.jpg
```

**Benefits:**
- Organized by product ID
- Support for image variants (thumbnails, medium)
- Easier cleanup when product is deleted

### 2.3 API Function Design

#### New Functions to Add in [`lib/products.ts`](lib/products.ts)

```typescript
// ============================================
// PRODUCT IMAGES API
// ============================================

interface ProductImage {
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

interface UploadImageOptions {
  file: File;
  productId: string;
  altText?: string;
  isPrimary?: boolean;
  generateThumbnail?: boolean;
}

/**
 * Upload a new product image
 */
export async function addProductImage(options: UploadImageOptions): Promise<ProductImage>

/**
 * Get all images for a product
 */
export async function getProductImages(productId: string): Promise<ProductImage[]>

/**
 * Update image metadata (alt text, sort order, primary status)
 */
export async function updateProductImage(imageId: string, data: Partial<ProductImage>): Promise<ProductImage>

/**
 * Delete a product image
 */
export async function removeProductImage(imageId: string): Promise<void>

/**
 * Replace an existing image
 */
export async function replaceProductImage(imageId: string, file: File): Promise<ProductImage>

/**
 * Reorder product images
 */
export async function reorderProductImages(productId: string, imageIds: string[]): Promise<void>

/**
 * Set primary image
 */
export async function setPrimaryImage(productId: string, imageId: string): Promise<void>

/**
 * Generate image variants (thumbnail, medium)
 */
export async function generateImageVariants(file: File): Promise<{
  original: string;
  thumbnail: string;
  medium: string;
}>
```

### 2.4 UI Component Design

#### 2.4.1 PhotoManager Component

Create a new reusable component for photo management:

```
components/
├── PhotoManager/
│   ├── index.tsx           # Main component
│   ├── PhotoUploader.tsx   # Upload dropzone
│   ├── PhotoGallery.tsx    # Image grid display
│   ├── PhotoEditor.tsx     # Single image editor
│   └── types.ts            # Component types
```

**PhotoManager Component Structure:**

```mermaid
graph TD
    A[PhotoManager] --> B[PhotoUploader]
    A --> C[PhotoGallery]
    C --> D[PhotoItem]
    D --> E[PhotoEditor Modal]
    B --> F[Dropzone]
    B --> G[File Input]
    C --> H[Drag and Drop Reorder]
    D --> I[Primary Badge]
    D --> J[Actions Menu]
```

#### 2.4.2 Component Features

**PhotoUploader:**
- Drag and drop zone
- File type validation
- File size validation
- Multiple file upload
- Upload progress indicator
- Image preview before upload

**PhotoGallery:**
- Grid display of images
- Drag and drop reordering
- Primary image indicator
- Quick actions (delete, set primary)
- Empty state placeholder

**PhotoEditor:**
- Alt text editing
- Primary image toggle
- Image preview
- Replace image option
- Delete confirmation

#### 2.4.3 Integration with AdminInventory

**Add Product Modal Changes:**
- Replace single image input with PhotoManager component
- Support multiple image upload
- Show upload progress

**Edit Product Modal Changes:**
- Replace single image input with PhotoManager component
- Show existing images in gallery
- Support adding/removing/reordering images

### 2.5 State Management

**New State Variables in AdminInventory:**

```typescript
// Image management state
const [productImages, setProductImages] = useState<Map<string, ProductImage[]>>(new Map());
const [uploadingImages, setUploadingImages] = useState(false);
const [imageUploadProgress, setImageUploadProgress] = useState<number>(0);
```

---

## 3. Implementation Steps

### Phase 1: Database and Storage Setup

1. **Create product_images table**
   - Run migration in Supabase
   - Add RLS policies
   - Create indexes

2. **Update Storage bucket configuration**
   - Configure allowed file types
   - Set size limits
   - Create folder structure

3. **Update TypeScript types**
   - Add ProductImage interface to [`types/supabase.ts`](types/supabase.ts)
   - Update Product interface if needed

### Phase 2: Backend Functions

1. **Add image management functions in [`lib/products.ts`](lib/products.ts)**
   - `addProductImage()`
   - `getProductImages()`
   - `updateProductImage()`
   - `removeProductImage()`
   - `replaceProductImage()`
   - `reorderProductImages()`
   - `setPrimaryImage()`

2. **Update existing functions**
   - Modify `toLocalProduct()` to include images
   - Update `fetchProducts()` to join images

### Phase 3: UI Components

1. **Create PhotoManager component**
   - Build PhotoUploader sub-component
   - Build PhotoGallery sub-component
   - Build PhotoEditor modal

2. **Update AdminInventory**
   - Integrate PhotoManager in Add Modal
   - Integrate PhotoManager in Edit Modal
   - Add image loading states

### Phase 4: Testing and Polish

1. **Testing**
   - Unit tests for image functions
   - Integration tests for upload flow
   - UI testing for drag and drop

2. **Polish**
   - Loading states
   - Error handling
   - Success notifications
   - Image optimization

---

## 4. File Changes Summary

### Files to Modify

| File | Changes |
|------|---------|
| [`supabase-schema.sql`](supabase-schema.sql) | Add product_images table, indexes, RLS policies |
| [`types/supabase.ts`](types/supabase.ts) | Add ProductImage interface and types |
| [`lib/products.ts`](lib/products.ts) | Add image management functions |
| [`pages/AdminInventory.tsx`](pages/AdminInventory.tsx) | Integrate PhotoManager component |

### Files to Create

| File | Purpose |
|------|---------|
| `components/PhotoManager/index.tsx` | Main photo manager component |
| `components/PhotoManager/PhotoUploader.tsx` | Upload dropzone component |
| `components/PhotoManager/PhotoGallery.tsx` | Image gallery component |
| `components/PhotoManager/PhotoEditor.tsx` | Image editor modal |
| `components/PhotoManager/types.ts` | Component type definitions |

---

## 5. Technical Considerations

### 5.1 Image Optimization

**Client-side optimization before upload:**
- Compress images using browser Canvas API
- Generate thumbnails client-side
- Convert to WebP for better compression

**Recommended libraries:**
- `browser-image-compression` for compression
- `react-dropzone` for drag and drop

### 5.2 Error Handling

**Upload errors:**
- File type validation
- File size validation
- Network errors
- Storage quota exceeded

**User feedback:**
- Toast notifications
- Progress indicators
- Error messages in UI

### 5.3 Performance

**Optimizations:**
- Lazy loading images
- Thumbnail generation
- Image caching
- Debounced reordering

### 5.4 Security

**Considerations:**
- File type validation (server-side)
- File size limits
- Authenticated uploads
- RLS policies on image table

---

## 6. Migration Strategy

### 6.1 Backward Compatibility

**Preserve existing `image_url` field:**
- Keep for backward compatibility
- Sync with primary image from product_images
- Create migration script to populate product_images

### 6.2 Data Migration

**Migration script:**
```sql
-- Migrate existing image_url to product_images
INSERT INTO product_images (product_id, image_url, is_primary, sort_order)
SELECT 
    id, 
    image_url, 
    true, 
    0
FROM products 
WHERE image_url IS NOT NULL;
```

---

## 7. Future Enhancements

1. **Image cropping/editing**
   - Built-in image editor
   - Crop, rotate, filters

2. **AI-powered features**
   - Automatic alt text generation
   - Image tagging
   - Background removal

3. **Bulk operations**
   - Bulk image upload
   - Bulk image delete
   - Import images from URL

4. **Image analytics**
   - Track image views
   - Performance metrics

---

## 8. Dependencies

### New Dependencies to Add

```json
{
  "dependencies": {
    "react-dropzone": "^14.2.3",
    "browser-image-compression": "^2.0.2",
    "@dnd-kit/core": "^6.1.0",
    "@dnd-kit/sortable": "^8.0.0"
  }
}
```

---

## 9. Conclusion

This design provides a comprehensive solution for photo upload and management in the B2B e-commerce application. The recommended approach uses a dedicated `product_images` table for better data integrity and future extensibility, while maintaining backward compatibility with the existing implementation.

The modular component architecture allows for easy reuse and testing, while the phased implementation approach enables incremental delivery of functionality.
