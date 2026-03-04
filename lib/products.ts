import { supabase } from './supabase';
import type { 
  Product, 
  Inventory, 
  Warehouse, 
  Store, 
  InventoryTransaction,
  LocationType,
  TransactionType,
  InventoryWithProduct as SupabaseInventoryWithProduct,
  InventoryWithWarehouse as SupabaseInventoryWithWarehouse,
  InventoryWithStore as SupabaseInventoryWithStore,
  StoreWithWarehouse as SupabaseStoreWithWarehouse,
  InventoryTransactionWithDetails as SupabaseInventoryTransactionWithDetails
} from '../types/supabase';

// ============================================
// IMAGE UPLOAD FUNCTIONS
// ============================================

/**
 * Ensures the 'products' storage bucket exists and is properly configured.
 * This function should be called during app initialization.
 * 
 * @returns {Promise<{exists: boolean, bucketId: string}>} Object indicating if bucket exists
 */
export async function ensureProductsBucketExists(): Promise<{exists: boolean, bucketId: string}> {
  const bucketId = 'products';
  console.log('[DEBUG] Checking if products bucket exists...');
  
  const { data: buckets, error } = await supabase.storage.listBuckets();
  
  // DEBUG: Log raw response to diagnose issues
  console.log('[DEBUG] listBuckets response:');
  console.log('  - error:', error ? error.message : 'null');
  console.log('  - buckets:', buckets);
  console.log('  - buckets type:', buckets === null ? 'null' : buckets === undefined ? 'undefined' : Array.isArray(buckets) ? 'array' : typeof buckets);
  console.log('  - buckets length:', buckets?.length ?? 'N/A');
  
  if (error) {
    console.error('[ERROR] Failed to list buckets:', error);
    throw new Error(`Failed to check storage configuration: ${error.message}`);
  }
  
  // DEBUG: Log each bucket name for debugging
  if (buckets && Array.isArray(buckets)) {
    console.log('[DEBUG] Available buckets:', buckets.map(b => b.name));
  }
  
  // Fix: Ensure exists is always a boolean, not undefined
  // Also try case-insensitive match as fallback
  const exists = buckets?.some(b => b.name === bucketId) ?? 
                 buckets?.some(b => b.name.toLowerCase() === bucketId.toLowerCase()) ?? 
                 false;
  console.log(`[DEBUG] Products bucket exists: ${exists} (bucketId: '${bucketId}')`);
  
  return { exists, bucketId };
}

/**
 * Creates the 'products' storage bucket if it doesn't exist.
 * Note: This requires admin/service role permissions. If this fails,
 * the bucket must be created manually via Supabase Dashboard → Storage.
 * 
 * @returns {Promise<boolean>} True if bucket was created or already exists
 */
export async function createProductsBucket(): Promise<boolean> {
  const { exists, bucketId } = await ensureProductsBucketExists();
  
  if (exists) {
    console.log('[DEBUG] Products bucket already exists');
    return true;
  }
  
  console.log('[INFO] Attempting to create products bucket...');
  
  const { data, error } = await supabase.storage.createBucket(bucketId, {
    public: true,
    allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
    fileSizeLimit: 5242880, // 5MB
  });
  
  if (error) {
    console.error('[ERROR] Failed to create products bucket:', error);
    // Return helpful error with manual creation instructions
    throw new Error(
      `Failed to create storage bucket '${bucketId}'. ` +
      `Please create it manually via Supabase Dashboard → Storage → New Bucket. ` +
      `Set bucket name to '${bucketId}', make it public, and add RLS policies.`
    );
  }
  
  console.log('[INFO] Products bucket created successfully:', data);
  return true;
}

/**
 * Upload an image file to Supabase Storage
 * @param file - The image file to upload
 * @param productId - Optional product ID for naming
 * @returns The public URL of the uploaded image
 */
export async function uploadProductImage(file: File, productId?: string): Promise<string> {
  console.log('[DEBUG] Starting image upload:', file.name, file.size);
  
  // Check if products bucket exists
  const { exists, bucketId } = await ensureProductsBucketExists();
  
  if (!exists) {
    console.warn('[WARN] Products bucket does not exist. Attempting to create it...');
    try {
      await createProductsBucket();
    } catch (createError) {
      console.error('[ERROR] Failed to create products bucket:', createError);
      throw new Error(
        `Storage bucket '${bucketId}' does not exist and could not be created. ` +
        `Please contact your administrator to create the bucket via ` +
        `Supabase Dashboard → Storage → New Bucket. ` +
        `Set bucket name to '${bucketId}', make it public, and configure RLS policies.`
      );
    }
  }
  
  const sanitizedName = file.name.replace(/[^a-zA-Z0-9.-]/g, '_');
  // Path format: uploads/public/filename - second folder must be 'public' to match RLS policies
  const fileName = productId 
    ? `uploads/public/${productId}-${Date.now()}-${sanitizedName}`
    : `uploads/public/${Date.now()}-${sanitizedName}`;
  
  console.log('[DEBUG] Generated filename:', fileName);
  
  const { data, error } = await supabase.storage
    .from(bucketId)
    .upload(fileName, file);

  if (error) {
    console.error('[ERROR] Supabase Storage upload error:', error);
    
    // Check if this is a bucket-not-found error
    if (error.message.includes('bucket') || error.message.includes('not found')) {
      throw new Error(
        `Storage bucket '${bucketId}' not found. ` +
        `Please create it via Supabase Dashboard → Storage → New Bucket. ` +
        `Bucket name: '${bucketId}', make it public, and add RLS policies for storage.objects.`
      );
    }
    
    throw new Error(`Failed to upload image: ${error.message}`);
  }

  console.log('[DEBUG] Upload successful, data:', data);

  const { data: publicUrlData } = supabase.storage
    .from(bucketId)
    .getPublicUrl(fileName);

  console.log('[DEBUG] Public URL generated:', publicUrlData.publicUrl);
  
  return publicUrlData.publicUrl;
}

/**
 * Delete an image from Supabase Storage
 * @param imageUrl - The public URL of the image to delete
 * @returns true if deletion was successful, false otherwise
 */
export async function deleteProductImage(imageUrl: string): Promise<boolean> {
  const bucket = 'products';
  
  // Extract filename from URL
  const urlParts = imageUrl.split('/');
  const filename = urlParts.slice(urlParts.indexOf(bucket) + 1).join('/');
  
  if (!filename) {
    console.error('[ERROR] Could not extract filename from URL:', imageUrl);
    return false;
  }
  
  const { error } = await supabase.storage
    .from(bucket)
    .remove([filename]);
  
  if (error) {
    console.error('[ERROR] Error deleting image:', error);
    return false;
  }
  
  return true;
}

// ============================================
// PRODUCT IMAGES CRUD FUNCTIONS
// ============================================

/**
 * Upload and add a new image for a product
 * @param productId - The product UUID
 * @param file - The image file to upload
 * @param options - Optional metadata (alt_text, sort_order, is_primary)
 * @returns The created ProductImage record
 */
export async function addProductImage(
  productId: string,
  file: File,
  options?: {
    alt_text?: string;
    sort_order?: number;
    is_primary?: boolean;
  }
): Promise<ProductImage> {
  try {
    // Ensure the products bucket exists
    await ensureProductsBucketExists();

    // Upload the image to storage
    const imageUrl = await uploadProductImage(file, productId);

    // If this is set as primary, unset other primary images for this product
    if (options?.is_primary) {
      await supabase
        .from('product_images')
        .update({ is_primary: false })
        .eq('product_id', productId);
    }

    // Get the current max sort_order for this product
    const { data: existingImages } = await supabase
      .from('product_images')
      .select('sort_order')
      .eq('product_id', productId)
      .order('sort_order', { ascending: false })
      .limit(1);

    const nextSortOrder = options?.sort_order ?? ((existingImages?.[0]?.sort_order ?? -1) + 1);

    // Insert the image record using the database function that bypasses RLS
    const { data: imageId, error: insertError } = await supabase
      .rpc('insert_product_image', {
        p_product_id: productId,
        p_image_url: imageUrl,
        p_alt_text: options?.alt_text || file.name.replace(/\.[^/.]+$/, ''),
        p_sort_order: nextSortOrder,
        p_is_primary: options?.is_primary ?? false,
        p_file_size: file.size,
        p_file_type: file.type
      });

    if (insertError) {
      // Try to clean up the uploaded file if database insert fails
      const cleaned = await deleteProductImage(imageUrl);
      if (!cleaned) {
        console.warn('[WARN] Failed to clean up uploaded file after database error:', imageUrl);
      }
      console.error('Error adding product image:', insertError);
      throw new Error(`Failed to add product image: ${insertError.message}`);
    }

    // Fetch the inserted record to return
    const { data: imageRecord, error: fetchError } = await supabase
      .from('product_images')
      .select('*')
      .eq('id', imageId)
      .single();

    if (fetchError) {
      console.error('Error fetching inserted image:', fetchError);
      throw new Error(`Failed to fetch inserted image: ${fetchError.message}`);
    }

    return imageRecord;
  } catch (error) {
    console.error('Error in addProductImage:', error);
    throw error;
  }
}

/**
 * Fetch all images for a product
 * @param productId - The product UUID
 * @returns Array of ProductImage records sorted by sort_order
 */
export async function getProductImages(productId: string): Promise<ProductImage[]> {
  try {
    const { data, error } = await supabase
      .from('product_images')
      .select('*')
      .eq('product_id', productId)
      .order('sort_order', { ascending: true });

    if (error) {
      console.error('Error fetching product images:', error);
      throw new Error(`Failed to fetch product images: ${error.message}`);
    }

    return data || [];
  } catch (error) {
    console.error('Error in getProductImages:', error);
    throw error;
  }
}

/**
 * Update image metadata (alt_text, sort_order, is_primary)
 * @param imageId - The image UUID
 * @param updates - The fields to update
 * @returns The updated ProductImage record
 */
export async function updateProductImage(
  imageId: string,
  updates: {
    alt_text?: string;
    sort_order?: number;
    is_primary?: boolean;
  }
): Promise<ProductImage> {
  try {
    // Update the image record using the database function that bypasses RLS
    const { error: updateError } = await supabase.rpc('update_product_image', {
      p_image_id: imageId,
      p_alt_text: updates.alt_text ?? null,
      p_sort_order: updates.sort_order ?? null,
      p_is_primary: updates.is_primary ?? null
    });

    if (updateError) {
      console.error('Error updating product image:', updateError);
      throw new Error(`Failed to update product image: ${updateError.message}`);
    }

    // Fetch the updated record
    const { data, error: fetchError } = await supabase
      .from('product_images')
      .select('*')
      .eq('id', imageId)
      .single();

    if (fetchError) {
      console.error('Error fetching updated image:', fetchError);
      throw new Error(`Failed to fetch updated image: ${fetchError.message}`);
    }

    return data;
  } catch (error) {
    console.error('Error in updateProductImage:', error);
    throw error;
  }
}

/**
 * Delete an image from storage and database
 * @param imageId - The image UUID
 * @returns true if deletion was successful
 */
export async function removeProductImage(imageId: string): Promise<boolean> {
  try {
    // First get the image to get the URL
    const { data: image, error: fetchError } = await supabase
      .from('product_images')
      .select('*')
      .eq('id', imageId)
      .single();

    if (fetchError) {
      console.error('Error fetching image for deletion:', fetchError);
      throw new Error(`Failed to fetch image: ${fetchError.message}`);
    }

    // Delete from storage
    let storageDeleted = true;
    if (image.image_url) {
      storageDeleted = await deleteProductImage(image.image_url);
      if (!storageDeleted) {
        console.warn('[WARN] Failed to delete image from storage, proceeding with database deletion');
      }
    }

    // Delete from database using the function that bypasses RLS
    const { error: deleteError } = await supabase.rpc('delete_product_image', {
      p_image_id: imageId
    });

    if (deleteError) {
      console.error('Error deleting product image from database:', deleteError);
      throw new Error(`Failed to delete product image: ${deleteError.message}`);
    }

    return true;
  } catch (error) {
    console.error('Error in removeProductImage:', error);
    throw error;
  }
}

/**
 * Replace an existing image with a new one
 * @param imageId - The existing image UUID to replace
 * @param file - The new image file
 * @param options - Optional metadata updates
 * @returns The updated ProductImage record
 */
export async function replaceProductImage(
  imageId: string,
  file: File,
  options?: {
    alt_text?: string;
    sort_order?: number;
    is_primary?: boolean;
  }
): Promise<ProductImage> {
  try {
    // Get the existing image
    const { data: existingImage, error: fetchError } = await supabase
      .from('product_images')
      .select('*')
      .eq('id', imageId)
      .single();

    if (fetchError) {
      console.error('Error fetching existing image:', fetchError);
      throw new Error(`Failed to fetch existing image: ${fetchError.message}`);
    }

    // Upload the new image
    const newImageUrl = await uploadProductImage(file, existingImage.product_id);

    // Delete the old image from storage
    let oldDeleted = true;
    if (existingImage.image_url) {
      oldDeleted = await deleteProductImage(existingImage.image_url);
      if (!oldDeleted) {
        console.warn('[WARN] Failed to delete old image from storage, proceeding with update');
      }
    }

    // If setting as primary, unset other primary images for this product
    if (options?.is_primary) {
      await supabase
        .from('product_images')
        .update({ is_primary: false })
        .eq('product_id', existingImage.product_id);
    }

    // Update the image record
    const { data, error } = await supabase
      .from('product_images')
      .update({
        image_url: newImageUrl,
        alt_text: options?.alt_text ?? existingImage.alt_text,
        sort_order: options?.sort_order ?? existingImage.sort_order,
        is_primary: options?.is_primary ?? existingImage.is_primary,
        file_size: file.size,
        file_type: file.type,
      })
      .eq('id', imageId)
      .select()
      .single();

    if (error) {
      // Try to clean up the new uploaded file if database update fails
      const cleaned = await deleteProductImage(newImageUrl);
      if (!cleaned) {
        console.warn('[WARN] Failed to clean up new uploaded file after database error:', newImageUrl);
      }
      console.error('Error updating image record:', error);
      throw new Error(`Failed to update image record: ${error.message}`);
    }

    return data;
  } catch (error) {
    console.error('Error in replaceProductImage:', error);
    throw error;
  }
}

/**
 * Set an image as the primary image for a product
 * This will unset is_primary on all other images for the product
 * @param imageId - The image UUID to set as primary
 * @returns The updated ProductImage record
 */
export async function setPrimaryImage(imageId: string): Promise<ProductImage> {
  try {
    // Get the image to find the product_id
    const { data: image, error: fetchError } = await supabase
      .from('product_images')
      .select('product_id')
      .eq('id', imageId)
      .single();

    if (fetchError) {
      console.error('Error fetching image:', fetchError);
      throw new Error(`Failed to fetch image: ${fetchError.message}`);
    }

    // Unset all primary images for this product
    const { error: unsetError } = await supabase
      .from('product_images')
      .update({ is_primary: false })
      .eq('product_id', image.product_id);

    if (unsetError) {
      console.error('Error unsetting primary images:', unsetError);
      throw new Error(`Failed to unset primary images: ${unsetError.message}`);
    }

    // Set the specified image as primary
    const { data, error } = await supabase
      .from('product_images')
      .update({ is_primary: true })
      .eq('id', imageId)
      .select()
      .single();

    if (error) {
      console.error('Error setting primary image:', error);
      throw new Error(`Failed to set primary image: ${error.message}`);
    }

    return data;
  } catch (error) {
    console.error('Error in setPrimaryImage:', error);
    throw error;
  }
}

// ============================================
// LOCAL TYPE DEFINITIONS
// ============================================

// Local product format (used in UI)
export interface LocalProduct {
  id: string;
  barcode: string;  // Maps to sku in Supabase
  name: string;
  brand: string;
  price: number;  // Maps to base_price in Supabase
  stock: number;
  lowStockThreshold: number;
  image?: string;
  description?: string;
  is_active?: boolean;
  is_featured?: boolean;
}

// Product Image type for multiple images per product
export interface ProductImage {
  id: string;
  product_id: string;
  image_url: string;
  alt_text?: string;
  sort_order: number;
  is_primary: boolean;
  file_size?: number;
  file_type?: string;
  created_at: string;
  updated_at: string;
}

export interface InventoryActivityEntry {
  id: string;
  product_id: string;
  product_name: string;
  product_sku: string | null;
  transaction_type: TransactionType;
  location_type: LocationType;
  location_id: string;
  quantity_change: number;
  previous_quantity: number;
  new_quantity: number;
  notes: string | null;
  created_at: string;
}

export interface DeletionInventorySnapshotItem {
  location_type: LocationType;
  location_id: string | null;
  location_name: string;
  quantity_available: number;
}

export interface ProductDeletionHistoryEntry {
  id: string;
  product_id: string | null;
  product_name: string;
  barcode: string | null;
  brand: string | null;
  price: number | null;
  total_stock: number;
  inventory_snapshot: DeletionInventorySnapshotItem[];
  delete_context: string | null;
  notes: string | null;
  deleted_by: string | null;
  deleted_at: string;
  deleted_user?: {
    email: string;
    first_name: string | null;
    last_name: string | null;
  } | null;
}

const LOCAL_DELETION_HISTORY_KEY = 'nuvetia_product_deletion_history';

function isMissingDeletionHistoryTableError(error: any): boolean {
  const code = String(error?.code || '');
  const message = String(error?.message || '').toLowerCase();
  const details = String(error?.details || '').toLowerCase();
  const hint = String(error?.hint || '').toLowerCase();
  const combined = `${message} ${details} ${hint}`;

  if (code === '42P01' || code === 'PGRST205' || code === 'PGRST204') return true;
  if (combined.includes('product_deletion_history') && combined.includes('schema cache')) return true;
  if (combined.includes("could not find the table 'public.product_deletion_history'")) return true;
  if (combined.includes('relation') && combined.includes('product_deletion_history') && combined.includes('does not exist')) return true;

  return false;
}

function readLocalDeletionHistory(): ProductDeletionHistoryEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_DELETION_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function appendLocalDeletionHistory(
  rows: Array<{
    product_id: string;
    product_name: string;
    barcode: string | null;
    brand: string | null;
    price: number | null;
    total_stock: number;
    inventory_snapshot: DeletionInventorySnapshotItem[];
    delete_context: string;
    notes: string;
    deleted_by: string | null;
  }>
): void {
  if (typeof window === 'undefined') return;

  const existing = readLocalDeletionHistory();
  const now = new Date().toISOString();
  const mapped: ProductDeletionHistoryEntry[] = rows.map((row, idx) => ({
    id: `local-${Date.now()}-${idx}`,
    product_id: row.product_id,
    product_name: row.product_name,
    barcode: row.barcode,
    brand: row.brand,
    price: row.price,
    total_stock: row.total_stock,
    inventory_snapshot: row.inventory_snapshot,
    delete_context: row.delete_context,
    notes: row.notes,
    deleted_by: row.deleted_by,
    deleted_at: now,
    deleted_user: null,
  }));

  const merged = [...mapped, ...existing].slice(0, 500);
  window.localStorage.setItem(LOCAL_DELETION_HISTORY_KEY, JSON.stringify(merged));
}

// Join types for local use
interface StoreWithWarehouse extends Store {
  warehouse: Warehouse | null;
}

interface InventoryWithProduct extends Inventory {
  product: Product | null;
}

interface InventoryTransactionWithDetails extends InventoryTransaction {
  product: Product | null;
  location: Warehouse | Store | null;
  user: { id: string; email: string; first_name: string | null; last_name: string | null } | null;
}

// ============================================
// PRODUCT MAPPING FUNCTIONS
// ============================================

// Map local product to Supabase format
export function toSupabaseProduct(local: Partial<LocalProduct>): Partial<Product> {
  // Ensure numeric values are actually numbers
  const basePrice = typeof local.price === 'number'
    ? local.price
    : parseFloat(local.price as string) || 0;
  
  const result: Partial<Product> = {
    sku: local.barcode,
    name: local.name,
    slug: local.name?.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '') || '',
    short_description: local.description || null,
    base_price: Number(basePrice), // Ensure it's a number, not a string
    is_active: local.is_active !== false,
    is_featured: local.is_featured || false,
  };

  // Only include image_url if explicitly provided
  if (local.image !== undefined) {
    result.image_url = local.image || null;
  }

  return result;
}

// Map Supabase product to local format
export function toLocalProduct(supabase: Product, totalStock: number = 0): LocalProduct {
  return {
    id: supabase.id,
    barcode: supabase.sku || '',
    name: supabase.name,
    brand: '',  // Will be joined from brand data
    price: supabase.base_price,
    stock: totalStock,
    lowStockThreshold: 10,  // Default value
    description: supabase.short_description || undefined,
    is_active: supabase.is_active,
    is_featured: supabase.is_featured,
    image: supabase.image_url || undefined,
  };
}

// ============================================
// WAREHOUSE FUNCTIONS
// ============================================

/**
 * Fetch a single warehouse by ID
 * @param id - The warehouse UUID
 * @returns The warehouse object or null if not found
 */
export async function getWarehouseById(id: string): Promise<Warehouse | null> {
  const { data, error } = await supabase
    .from('warehouses')
    .select('*')
    .eq('id', id)
    .single();

  if (error) {
    console.error('Error fetching warehouse:', error);
    throw error;
  }

  return data;
}

/**
 * Fetch all active warehouses
 * @returns Array of active warehouse objects
 */
export async function getAllWarehouses(): Promise<Warehouse[]> {
  const { data, error } = await supabase
    .from('warehouses')
    .select('*')
    .eq('is_active', true)
    .order('name');

  if (error) {
    console.error('Error fetching warehouses:', error);
    throw error;
  }

  return data || [];
}

// ============================================
// STORE FUNCTIONS
// ============================================

/**
 * Fetch a single store by ID
 * @param id - The store UUID
 * @returns The store object with warehouse info or null if not found
 */
export async function getStoreById(id: string): Promise<StoreWithWarehouse | null> {
  const { data, error } = await supabase
    .from('stores')
    .select('*, warehouse:warehouses(*)')
    .eq('id', id)
    .single();

  if (error) {
    console.error('Error fetching store:', error);
    throw error;
  }

  return data;
}

/**
 * Fetch all active stores
 * @returns Array of active store objects with warehouse info
 */
export async function getAllStores(): Promise<StoreWithWarehouse[]> {
  const { data, error } = await supabase
    .from('stores')
    .select('*, warehouse:warehouses(*)')
    .eq('is_active', true)
    .order('name');

  if (error) {
    console.error('Error fetching stores:', error);
    throw error;
  }

  return data || [];
}

/**
 * Fetch all stores for a specific warehouse
 * @param warehouseId - The warehouse UUID
 * @returns Array of store objects belonging to the warehouse
 */
export async function getStoresByWarehouse(warehouseId: string): Promise<Store[]> {
  const { data, error } = await supabase
    .from('stores')
    .select('*')
    .eq('warehouse_id', warehouseId)
    .eq('is_active', true)
    .order('name');

  if (error) {
    console.error('Error fetching stores by warehouse:', error);
    throw error;
  }

  return data || [];
}

// ============================================
// INVENTORY GETTER FUNCTIONS
// ============================================

/**
 * Fetch all inventory records for a product across all locations
 * @param productId - The product UUID
 * @returns Array of inventory records for the product
 */
export async function getInventoryByProduct(productId: string): Promise<Inventory[]> {
  const { data, error } = await supabase
    .from('inventory')
    .select('*')
    .eq('product_id', productId);

  if (error) {
    console.error('Error fetching inventory by product:', error);
    throw error;
  }

  return data || [];
}

/**
 * Fetch all inventory rows for a product at a specific location.
 * This is used internally to safely handle duplicate rows.
 */
async function getInventoryRowsAtLocation(
  productId: string,
  locationType: LocationType,
  locationId: string
): Promise<Inventory[]> {
  let query = supabase
    .from('inventory')
    .select('*')
    .eq('product_id', productId)
    .eq('location_type', locationType);

  if (locationType === 'warehouse') {
    query = query.eq('warehouse_id', locationId);
  } else {
    query = query.eq('store_id', locationId);
  }

  const { data, error } = await query.order('created_at', { ascending: true });

  if (error) {
    console.error('Error fetching inventory rows at location:', error);
    throw error;
  }

  return data || [];
}

/**
 * Sum quantity across all rows at one location.
 */
function sumLocationQuantity(rows: Inventory[]): number {
  return rows.reduce((sum, row) => sum + (row.quantity_available || 0), 0);
}

/**
 * Persist a single canonical row for a location and remove duplicates.
 */
async function setInventoryQuantityAtLocation(
  productId: string,
  locationType: LocationType,
  locationId: string,
  quantity: number,
  options?: { markRestocked?: boolean; existingRows?: Inventory[] }
): Promise<Inventory> {
  const rows = options?.existingRows ?? await getInventoryRowsAtLocation(productId, locationType, locationId);
  const nowIso = new Date().toISOString();

  const payload: Partial<Inventory> & {
    product_id: string;
    location_type: LocationType;
    warehouse_id: string | null;
    store_id: string | null;
    quantity_available: number;
    last_updated: string;
    last_restocked_at?: string;
  } = {
    product_id: productId,
    location_type: locationType,
    warehouse_id: locationType === 'warehouse' ? locationId : null,
    store_id: locationType === 'store' ? locationId : null,
    quantity_available: quantity,
    last_updated: nowIso,
  };

  if (options?.markRestocked) {
    payload.last_restocked_at = nowIso;
  }

  if (rows.length === 0) {
    const { data: inserted, error: insertError } = await supabase
      .from('inventory')
      .insert(payload)
      .select()
      .single();

    if (insertError) {
      console.error('Error inserting inventory row:', insertError);
      throw insertError;
    }

    return inserted;
  }

  const [primaryRow, ...duplicateRows] = rows;

  const { data: updated, error: updateError } = await supabase
    .from('inventory')
    .update(payload)
    .eq('id', primaryRow.id)
    .select()
    .single();

  if (updateError) {
    console.error('Error updating inventory row:', updateError);
    throw updateError;
  }

  if (duplicateRows.length > 0) {
    const duplicateIds = duplicateRows.map(row => row.id);
    const { error: deleteError } = await supabase
      .from('inventory')
      .delete()
      .in('id', duplicateIds);

    if (deleteError) {
      console.warn('Failed to delete duplicate inventory rows:', deleteError);
    }
  }

  return updated;
}

/**
 * Fetch all inventory records for a specific location
 * @param locationType - Either 'warehouse' or 'store'
 * @param locationId - The UUID of the warehouse or store
 * @returns Array of inventory records for the location
 */
export async function getInventoryByLocation(
  locationType: LocationType,
  locationId: string
): Promise<SupabaseInventoryWithProduct[]> {
  const column = locationType === 'warehouse' ? 'warehouse_id' : 'store_id';
  
  const { data, error } = await supabase
    .from('inventory')
    .select('*, product:products(*)')
    .eq(column, locationId);

  if (error) {
    console.error('Error fetching inventory by location:', error);
    throw error;
  }

  return data || [];
}

/**
 * Fetch inventory for a specific product at a specific location
 * @param productId - The product UUID
 * @param locationType - Either 'warehouse' or 'store'
 * @param locationId - The UUID of the warehouse or store
 * @returns The inventory record or null if not found
 */
export async function getInventoryAtLocation(
  productId: string,
  locationType: LocationType,
  locationId: string
): Promise<Inventory | null> {
  const rows = await getInventoryRowsAtLocation(productId, locationType, locationId);
  if (rows.length === 0) return null;

  if (rows.length === 1) return rows[0];

  // Return a synthetic single record with aggregated quantity when duplicates exist.
  return {
    ...rows[0],
    quantity_available: sumLocationQuantity(rows),
  };
}

/**
 * Fetch a single inventory record by ID
 * @param id - The inventory UUID
 * @returns The inventory record with product info or null
 */
export async function getInventoryById(id: string): Promise<SupabaseInventoryWithProduct | null> {
  const { data, error } = await supabase
    .from('inventory')
    .select('*, product:products(*)')
    .eq('id', id)
    .single();

  if (error) {
    console.error('Error fetching inventory by ID:', error);
    throw error;
  }

  return data;
}

// ============================================
// INVENTORY TRANSACTION FUNCTIONS
// ============================================

/**
 * Get transaction history for a product
 * @param productId - The product UUID
 * @param locationId - Optional location ID to filter by
 * @param limit - Maximum number of transactions to return (default 50)
 * @returns Array of inventory transactions
 */
export async function getInventoryTransactions(
  productId: string,
  locationId?: string,
  limit: number = 50
): Promise<SupabaseInventoryTransactionWithDetails[]> {
  let query = supabase
    .from('inventory_transactions')
    .select(`
      *,
      product:products(*),
      user:users(id, email, first_name, last_name)
    `)
    .eq('product_id', productId)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (locationId) {
    query = query.eq('location_id', locationId);
  }

  const { data, error } = await query;

  if (error) {
    console.error('Error fetching inventory transactions:', error);
    throw error;
  }

  return data || [];
}

/**
 * Get recent inventory activity across all products
 * @param limit - Maximum number of records to return (default 200)
 */
export async function getRecentInventoryActivity(limit: number = 200): Promise<InventoryActivityEntry[]> {
  const { data, error } = await supabase
    .from('inventory_transactions')
    .select(`
      id,
      product_id,
      transaction_type,
      location_type,
      location_id,
      quantity_change,
      previous_quantity,
      new_quantity,
      notes,
      created_at,
      product:products(name, sku)
    `)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) {
    console.error('Error fetching recent inventory activity:', error);
    throw error;
  }

  const rows = (data || []) as any[];
  return rows.map((row) => ({
    id: row.id,
    product_id: row.product_id,
    product_name: row.product?.name || 'Produkt i panjohur',
    product_sku: row.product?.sku || null,
    transaction_type: row.transaction_type,
    location_type: row.location_type,
    location_id: row.location_id,
    quantity_change: row.quantity_change,
    previous_quantity: row.previous_quantity,
    new_quantity: row.new_quantity,
    notes: row.notes || null,
    created_at: row.created_at,
  }));
}

/**
 * Get deleted products history
 * @param limit - Maximum number of records to return (default 200)
 */
export async function getProductDeletionHistory(limit: number = 200): Promise<ProductDeletionHistoryEntry[]> {
  const { data, error } = await supabase
    .from('product_deletion_history')
    .select(`
      id,
      product_id,
      product_name,
      barcode,
      brand,
      price,
      total_stock,
      inventory_snapshot,
      delete_context,
      notes,
      deleted_by,
      deleted_at,
      deleted_user:users(email, first_name, last_name)
    `)
    .order('deleted_at', { ascending: false })
    .limit(limit);

  if (error) {
    if (isMissingDeletionHistoryTableError(error)) {
      return readLocalDeletionHistory().slice(0, limit);
    }
    console.error('Error fetching product deletion history:', error);
    throw error;
  }

  return (data || []) as ProductDeletionHistoryEntry[];
}

// ============================================
// INPUT VALIDATION FUNCTIONS
// ============================================

/**
 * Validate that a quantity is a positive integer
 * @param quantity - The quantity to validate
 * @returns true if valid, false otherwise
 */
export function validateQuantity(quantity: number): boolean {
  return Number.isInteger(quantity) && quantity > 0;
}

/**
 * Validate location parameters
 * @param locationType - Either 'warehouse' or 'store'
 * @param warehouseId - Warehouse UUID (required if locationType is 'warehouse')
 * @param storeId - Store UUID (required if locationType is 'store')
 * @returns Object with isValid flag and error message if invalid
 */
export function validateLocation(
  locationType: LocationType,
  warehouseId?: string,
  storeId?: string
): { isValid: boolean; error?: string } {
  if (locationType === 'warehouse' && !warehouseId) {
    return { isValid: false, error: 'warehouse_id is required when location_type is warehouse' };
  }
  if (locationType === 'store' && !storeId) {
    return { isValid: false, error: 'store_id is required when location_type is store' };
  }
  return { isValid: true };
}

/**
 * Check if sufficient stock exists at a location
 * @param productId - The product UUID
 * @param locationType - Either 'warehouse' or 'store'
 * @param locationId - The UUID of the warehouse or store
 * @param requestedQuantity - The quantity needed
 * @returns Object with isSufficient flag and current quantity
 */
export async function checkSufficientStock(
  productId: string,
  locationType: LocationType,
  locationId: string,
  requestedQuantity: number
): Promise<{ isSufficient: boolean; currentQuantity: number }> {
  const inventory = await getInventoryAtLocation(productId, locationType, locationId);
  const currentQuantity = inventory?.quantity_available || 0;
  
  return {
    isSufficient: currentQuantity >= requestedQuantity,
    currentQuantity
  };
}

// ============================================
// INVENTORY MODIFICATION FUNCTIONS
// ============================================

/**
 * Add quantity to inventory with transaction logging
 * @param productId - The product UUID
 * @param locationType - Either 'warehouse' or 'store'
 * @param locationId - The UUID of the warehouse or store
 * @param quantity - Quantity to add (positive integer)
 * @param notes - Optional notes for the transaction
 * @param createdBy - Optional user ID who created this transaction
 * @returns The updated inventory record
 */
export async function addProductQuantity(
  productId: string,
  locationType: LocationType,
  locationId: string,
  quantity: number,
  notes?: string,
  createdBy?: string
): Promise<Inventory> {
  // Validate inputs
  if (!validateQuantity(quantity)) {
    throw new Error('Quantity must be a positive integer');
  }

  const locationValidation = validateLocation(
    locationType,
    locationType === 'warehouse' ? locationId : undefined,
    locationType === 'store' ? locationId : undefined
  );
  if (!locationValidation.isValid) {
    throw new Error(locationValidation.error);
  }

  const existingRows = await getInventoryRowsAtLocation(productId, locationType, locationId);
  const previousQuantity = sumLocationQuantity(existingRows);
  const newQuantity = previousQuantity + quantity;
  const updatedInventory = await setInventoryQuantityAtLocation(
    productId,
    locationType,
    locationId,
    newQuantity,
    { markRestocked: true, existingRows }
  );

  // Create transaction record
  await createInventoryTransaction({
    product_id: productId,
    location_type: locationType,
    location_id: locationId,
    transaction_type: 'add',
    quantity_change: quantity,
    previous_quantity: previousQuantity,
    new_quantity: newQuantity,
    notes: notes,
    created_by: createdBy,
  });

  return updatedInventory;
}

/**
 * Remove quantity from inventory with validation
 * @param productId - The product UUID
 * @param locationType - Either 'warehouse' or 'store'
 * @param locationId - The UUID of the warehouse or store
 * @param quantity - Quantity to remove (positive integer)
 * @param notes - Optional notes for the transaction
 * @param createdBy - Optional user ID who created this transaction
 * @returns The updated inventory record
 */
export async function removeProductQuantity(
  productId: string,
  locationType: LocationType,
  locationId: string,
  quantity: number,
  notes?: string,
  createdBy?: string
): Promise<Inventory> {
  // Validate inputs
  if (!validateQuantity(quantity)) {
    throw new Error('Quantity must be a positive integer');
  }

  const locationValidation = validateLocation(
    locationType,
    locationType === 'warehouse' ? locationId : undefined,
    locationType === 'store' ? locationId : undefined
  );
  if (!locationValidation.isValid) {
    throw new Error(locationValidation.error);
  }

  const existingRows = await getInventoryRowsAtLocation(productId, locationType, locationId);
  const previousQuantity = sumLocationQuantity(existingRows);
  if (previousQuantity < quantity) {
    throw new Error(`Insufficient stock. Available: ${previousQuantity}, Requested: ${quantity}`);
  }
  const newQuantity = previousQuantity - quantity;
  const updatedInventory = await setInventoryQuantityAtLocation(
    productId,
    locationType,
    locationId,
    newQuantity,
    { existingRows }
  );

  // Create transaction record
  await createInventoryTransaction({
    product_id: productId,
    location_type: locationType,
    location_id: locationId,
    transaction_type: 'remove',
    quantity_change: -quantity,
    previous_quantity: previousQuantity,
    new_quantity: newQuantity,
    notes: notes,
    created_by: createdBy,
  });

  return updatedInventory;
}

/**
 * Adjust inventory to a specific quantity with transaction logging
 * @param productId - The product UUID
 * @param locationType - Either 'warehouse' or 'store'
 * @param locationId - The UUID of the warehouse or store
 * @param newQuantity - The new quantity (non-negative integer)
 * @param notes - Optional notes for the transaction
 * @param createdBy - Optional user ID who created this transaction
 * @returns The updated inventory record
 */
export async function adjustProductQuantity(
  productId: string,
  locationType: LocationType,
  locationId: string,
  newQuantity: number,
  notes?: string,
  createdBy?: string
): Promise<Inventory> {
  // Validate inputs
  if (!Number.isInteger(newQuantity) || newQuantity < 0) {
    throw new Error('Quantity must be a non-negative integer');
  }

  const locationValidation = validateLocation(
    locationType,
    locationType === 'warehouse' ? locationId : undefined,
    locationType === 'store' ? locationId : undefined
  );
  if (!locationValidation.isValid) {
    throw new Error(locationValidation.error);
  }

  const existingRows = await getInventoryRowsAtLocation(productId, locationType, locationId);
  const previousQuantity = sumLocationQuantity(existingRows);
  const quantityChange = newQuantity - previousQuantity;
  const updatedInventory = await setInventoryQuantityAtLocation(
    productId,
    locationType,
    locationId,
    newQuantity,
    { existingRows }
  );

  // Create transaction record
  await createInventoryTransaction({
    product_id: productId,
    location_type: locationType,
    location_id: locationId,
    transaction_type: 'adjust',
    quantity_change: quantityChange,
    previous_quantity: previousQuantity,
    new_quantity: newQuantity,
    notes: notes,
    created_by: createdBy,
  });

  return updatedInventory;
}

/**
 * Transfer products between locations
 * @param productId - The product UUID
 * @param fromLocationType - Source location type ('warehouse' | 'store')
 * @param fromLocationId - Source location UUID
 * @param toLocationType - Destination location type ('warehouse' | 'store')
 * @param toLocationId - Destination location UUID
 * @param quantity - Quantity to transfer (positive integer)
 * @param notes - Optional notes for the transactions
 * @param createdBy - Optional user ID who created this transaction
 * @returns Object with source and destination inventory records
 */
export async function transferProductBetweenLocations(
  productId: string,
  fromLocationType: LocationType,
  fromLocationId: string,
  toLocationType: LocationType,
  toLocationId: string,
  quantity: number,
  notes?: string,
  createdBy?: string
): Promise<{ fromInventory: Inventory; toInventory: Inventory }> {
  // Validate inputs
  if (!validateQuantity(quantity)) {
    throw new Error('Quantity must be a positive integer');
  }

  const fromValidation = validateLocation(
    fromLocationType,
    fromLocationType === 'warehouse' ? fromLocationId : undefined,
    fromLocationType === 'store' ? fromLocationId : undefined
  );
  if (!fromValidation.isValid) {
    throw new Error(fromValidation.error);
  }

  const toValidation = validateLocation(
    toLocationType,
    toLocationType === 'warehouse' ? toLocationId : undefined,
    toLocationType === 'store' ? toLocationId : undefined
  );
  if (!toValidation.isValid) {
    throw new Error(toValidation.error);
  }

  const sourceRows = await getInventoryRowsAtLocation(productId, fromLocationType, fromLocationId);
  const previousFromQuantity = sumLocationQuantity(sourceRows);
  if (previousFromQuantity < quantity) {
    throw new Error(`Insufficient stock at source location. Available: ${previousFromQuantity}, Requested: ${quantity}`);
  }
  const newFromQuantity = previousFromQuantity - quantity;
  const destinationRows = await getInventoryRowsAtLocation(productId, toLocationType, toLocationId);
  const previousToQuantity = sumLocationQuantity(destinationRows);
  const newToQuantity = previousToQuantity + quantity;
  const fromInventory = await setInventoryQuantityAtLocation(
    productId,
    fromLocationType,
    fromLocationId,
    newFromQuantity,
    { existingRows: sourceRows }
  );
  const toInv = await setInventoryQuantityAtLocation(
    productId,
    toLocationType,
    toLocationId,
    newToQuantity,
    { markRestocked: true, existingRows: destinationRows }
  );

  // Create transaction records for both locations
  await createInventoryTransaction({
    product_id: productId,
    location_type: fromLocationType,
    location_id: fromLocationId,
    transaction_type: 'transfer_out',
    quantity_change: -quantity,
    previous_quantity: previousFromQuantity,
    new_quantity: newFromQuantity,
    notes: `${notes || 'Transfer out'} - To: ${toLocationType} ${toLocationId}`,
    created_by: createdBy,
  });

  await createInventoryTransaction({
    product_id: productId,
    location_type: toLocationType,
    location_id: toLocationId,
    transaction_type: 'transfer_in',
    quantity_change: quantity,
    previous_quantity: previousToQuantity,
    new_quantity: newToQuantity,
    notes: `${notes || 'Transfer in'} - From: ${fromLocationType} ${fromLocationId}`,
    created_by: createdBy,
  });

  return { fromInventory: fromInventory, toInventory: toInv };
}

// ============================================
// HELPER FUNCTIONS
// ============================================

/**
 * Create an inventory transaction record
 * @param transaction - The transaction details
 * @returns The created transaction record
 */
async function createInventoryTransaction(
  transaction: Partial<InventoryTransaction>
): Promise<InventoryTransaction> {
  const { data, error } = await supabase
    .from('inventory_transactions')
    .insert(transaction)
    .select()
    .single();

  if (error) {
    console.error('Error creating inventory transaction:', error);
    throw error;
  }

  return data;
}

/**
 * Update minimum quantity threshold for inventory
 * @param productId - The product UUID
 * @param locationType - Either 'warehouse' or 'store'
 * @param locationId - The UUID of the warehouse or store
 * @param minQuantity - The new minimum quantity
 */
export async function updateMinQuantity(
  productId: string,
  locationType: LocationType,
  locationId: string,
  minQuantity: number
): Promise<void> {
  if (!Number.isInteger(minQuantity) || minQuantity < 0) {
    throw new Error('minQuantity must be a non-negative integer');
  }

  let query = supabase
    .from('inventory')
    .update({ 
      min_quantity: minQuantity,
      last_updated: new Date().toISOString(),
    })
    .eq('product_id', productId);

  if (locationType === 'warehouse') {
    query = query.eq('warehouse_id', locationId);
  } else {
    query = query.eq('store_id', locationId);
  }

  const { error } = await query;

  if (error) {
    console.error('Error updating min quantity:', error);
    throw error;
  }
}

/**
 * Update reorder level for inventory
 * @param productId - The product UUID
 * @param locationType - Either 'warehouse' or 'store'
 * @param locationId - The UUID of the warehouse or store
 * @param reorderLevel - The new reorder level
 */
export async function updateReorderLevel(
  productId: string,
  locationType: LocationType,
  locationId: string,
  reorderLevel: number
): Promise<void> {
  if (!Number.isInteger(reorderLevel) || reorderLevel < 0) {
    throw new Error('reorderLevel must be a non-negative integer');
  }

  let query = supabase
    .from('inventory')
    .update({ 
      reorder_level: reorderLevel,
      last_updated: new Date().toISOString(),
    })
    .eq('product_id', productId);

  if (locationType === 'warehouse') {
    query = query.eq('warehouse_id', locationId);
  } else {
    query = query.eq('store_id', locationId);
  }

  const { error } = await query;

  if (error) {
    console.error('Error updating reorder level:', error);
    throw error;
  }
}

// ============================================
// LEGACY FUNCTIONS (Updated for new schema)
// ============================================

/**
 * Fetch all products with their inventory totals
 * @returns LocalProduct array with stock information
 */
export async function fetchProducts(): Promise<LocalProduct[]> {
  // Fetch products
  const { data: products, error: productsError } = await supabase
    .from('products')
    .select('*')
    .eq('is_active', true)
    .order('name');

  if (productsError) {
    console.error('Error fetching products:', productsError);
    throw productsError;
  }

  // Fetch brands for name mapping
  const { data: brands } = await supabase.from('brands').select('id, name');
  const brandMap = new Map(brands?.map(b => [b.id, b.name]) || []);

  // Fetch inventory for stock totals
  const { data: inventory } = await supabase.from('inventory').select('product_id, quantity_available');
  
  console.log('[DEBUG fetchProducts] Inventory data:', JSON.stringify(inventory, null, 2));
  
  // Calculate total stock per product
  const stockMap = new Map<string, number>();
  inventory?.forEach(item => {
    const current = stockMap.get(item.product_id) || 0;
    stockMap.set(item.product_id, current + (item.quantity_available || 0));
  });

  // Combine data
  const result = (products || []).map(p => ({
    id: p.id,
    barcode: p.sku || '',
    name: p.name,
    brand: brandMap.get(p.brand_id) || 'General',
    price: p.base_price,
    stock: stockMap.get(p.id) || 0,
    lowStockThreshold: 10,
    description: p.short_description || undefined,
    is_active: p.is_active,
    is_featured: p.is_featured,
    image: p.image_url || undefined,
  }));

  return result;
}

/**
 * Add a new product
 * @param product - The product data to add
 * @returns The created product in local format
 */
export async function addProduct(product: Partial<LocalProduct>): Promise<LocalProduct> {
  // Validate required fields
  if (!product.name || !product.name.trim()) {
    throw new Error('Product name is required');
  }
  
  if (!product.price || product.price < 0) {
    throw new Error('Valid price is required');
  }

  const supabaseProduct = toSupabaseProduct(product);
  
  // Validate slug is not empty
  if (!supabaseProduct.slug) {
    throw new Error('Product name must contain at least one alphanumeric character');
  }
  
  // Resolve brand name to brand_id only if brand is provided and not empty
  if (product.brand && product.brand.trim()) {
    try {
      const brandId = await getOrCreateBrand(product.brand);
      (supabaseProduct as any).brand_id = brandId;
    } catch (err) {
      console.error('[DEBUG addProduct] Error resolving brand:', err);
      // Continue without brand_id if brand resolution fails
    }
  }
  
  console.log('[DEBUG addProduct] Inserting product:', JSON.stringify(supabaseProduct, null, 2));
  
  const { data, error } = await supabase
    .from('products')
    .insert(supabaseProduct)
    .select()
    .single();

  if (error) {
    console.error('[DEBUG addProduct] Supabase error:', error);
    console.error('[DEBUG addProduct] Error code:', error.code);
    console.error('[DEBUG addProduct] Error message:', error.message);
    console.error('[DEBUG addProduct] Error details:', JSON.stringify(error.details, null, 2));
    
    // Provide more helpful error messages
    if (error.code === '23505') {
      throw new Error('Produkti me këtë barkod ose emër ekziston tashmë.');
    } else if (error.code === '23502') {
      throw new Error('Ju lutem plotësoni të gjitha fushat e detyrueshme.');
    } else if (error.message?.includes('slug')) {
      throw new Error('Problem me emrin e produktit. Provoni një emër tjetër.');
    }
    throw error;
  }

  console.log('[DEBUG addProduct] Product created successfully:', data.id);
  
  return toLocalProduct(data);
}

/**
 * Update an existing product
 * @param id - The product UUID
 * @param updates - The fields to update
 * @returns The updated product in local format
 */
export async function updateProduct(id: string, updates: Partial<LocalProduct>): Promise<LocalProduct> {
  const supabaseUpdates = toSupabaseProduct(updates);
  
  // Resolve brand name to brand_id
  if (updates.brand) {
    try {
      const brandId = await getOrCreateBrand(updates.brand);
      (supabaseUpdates as any).brand_id = brandId;
    } catch (err) {
      console.error('[DEBUG updateProduct] Error resolving brand:', err);
    }
  }
  
  const { data, error } = await supabase
    .from('products')
    .update(supabaseUpdates)
    .eq('id', id)
    .select()
    .single();

  if (error) {
    console.error('Error updating product:', error);
    throw error;
  }

  return toLocalProduct(data);
}

/**
 * Delete a product from the database.
 * Also nulls product references in order_items so historical orders remain valid.
 * @param id - The product UUID
 */
export async function deleteProduct(id: string): Promise<void> {
  await createProductDeletionHistory([id], 'single');

  const { error: orderItemsError } = await supabase
    .from('order_items')
    .update({ product_id: null })
    .eq('product_id', id);

  if (orderItemsError) {
    console.error('Error unlinking order_items before product delete:', orderItemsError);
    throw orderItemsError;
  }

  const { data, error } = await supabase
    .from('products')
    .delete()
    .eq('id', id)
    .select('id');

  if (error) {
    console.error('Error deleting product:', error);
    throw error;
  }

  if (!data || data.length === 0) {
    throw new Error('Product was not deleted from database.');
  }
}

/**
 * Bulk delete multiple products from the database.
 * Also nulls product references in order_items so historical orders remain valid.
 * @param ids - Array of product UUIDs to delete
 * @returns The number of products deleted
 */
export async function bulkDeleteProducts(ids: string[]): Promise<number> {
  if (ids.length === 0) {
    return 0;
  }

  await createProductDeletionHistory(ids, 'bulk');

  const { error: orderItemsError } = await supabase
    .from('order_items')
    .update({ product_id: null })
    .in('product_id', ids);

  if (orderItemsError) {
    console.error('Error unlinking order_items before bulk product delete:', orderItemsError);
    throw orderItemsError;
  }

  const { data, error } = await supabase
    .from('products')
    .delete()
    .in('id', ids)
    .select('id');

  if (error) {
    console.error('Error bulk deleting products:', error);
    throw error;
  }

  if (!data || data.length === 0) {
    throw new Error('No products were deleted from database.');
  }

  return data?.length || 0;
}

async function createProductDeletionHistory(
  productIds: string[],
  context: 'single' | 'bulk'
): Promise<void> {
  const { data: userData } = await supabase.auth.getUser();
  const deletedBy = userData.user?.id || null;

  const { data: products, error: productsError } = await supabase
    .from('products')
    .select('id, name, sku, base_price, brand:brands(name)')
    .in('id', productIds);

  if (productsError) {
    console.error('Error loading products for deletion history:', productsError);
    throw new Error(`Nuk u arrit regjistrimi i historikut te fshirjes: ${productsError.message}`);
  }

  const productRows = (products || []) as any[];
  if (productRows.length === 0) {
    throw new Error('Nuk u gjet produkt per historik para fshirjes.');
  }

  const { data: inventoryRows, error: inventoryError } = await supabase
    .from('inventory')
    .select('product_id, location_type, warehouse_id, store_id, quantity_available, warehouse:warehouses(name), store:stores(name)')
    .in('product_id', productIds);

  if (inventoryError) {
    console.error('Error loading inventory for deletion history:', inventoryError);
    throw new Error(`Nuk u arrit regjistrimi i inventarit para fshirjes: ${inventoryError.message}`);
  }

  const invMap = new Map<string, any[]>();
  ((inventoryRows || []) as any[]).forEach((row) => {
    const key = row.product_id;
    if (!invMap.has(key)) invMap.set(key, []);
    invMap.get(key)!.push(row);
  });

  const historyRows = productRows.map((productRow) => {
    const rows = invMap.get(productRow.id) || [];
    const snapshot: DeletionInventorySnapshotItem[] = rows.map((row) => {
      const isWarehouse = row.location_type === 'warehouse';
      const locationId = isWarehouse ? row.warehouse_id : row.store_id;
      const locationName = isWarehouse
        ? row.warehouse?.name || 'Depo'
        : row.store?.name || 'Dyqan';
      return {
        location_type: row.location_type,
        location_id: locationId || null,
        location_name: locationName,
        quantity_available: Number(row.quantity_available || 0),
      };
    });

    const totalStock = snapshot.reduce((sum, item) => sum + item.quantity_available, 0);
    const brandName = typeof productRow.brand?.name === 'string' ? productRow.brand.name : null;

    return {
      product_id: productRow.id,
      product_name: productRow.name,
      barcode: productRow.sku || null,
      brand: brandName,
      price: productRow.base_price ?? null,
      total_stock: totalStock,
      inventory_snapshot: snapshot,
      delete_context: context,
      notes: context === 'bulk' ? 'Bulk delete nga paneli i inventarit' : 'Single delete nga paneli i inventarit',
      deleted_by: deletedBy,
    };
  });

  const { error: insertError } = await supabase
    .from('product_deletion_history')
    .insert(historyRows);

  if (insertError) {
    if (isMissingDeletionHistoryTableError(insertError)) {
      console.warn('product_deletion_history table missing, storing delete history in localStorage fallback.');
      appendLocalDeletionHistory(historyRows as any);
      return;
    }
    console.error('Error inserting product deletion history:', insertError);
    throw new Error(`Nuk u ruajt historiku i fshirjes: ${insertError.message}`);
  }
}

/**
 * Hard delete a product (use with caution)
 * @param id - The product UUID
 */
export async function hardDeleteProduct(id: string): Promise<void> {
  const { error } = await supabase
    .from('products')
    .delete()
    .eq('id', id);

  if (error) {
    console.error('Error hard deleting product:', error);
    throw error;
  }
}

/**
 * Update product price
 * @param id - The product UUID
 * @param price - The new price
 */
export async function updateProductPrice(id: string, price: number): Promise<void> {
  const { error } = await supabase
    .from('products')
    .update({ base_price: Number(price) })
    .eq('id', id);

  if (error) {
    console.error('Error updating product price:', error);
    throw error;
  }
}

/**
 * Fetch all active brands
 * @returns Array of brand objects
 */
export async function fetchBrands(): Promise<{ id: string; name: string }[]> {
  const { data, error } = await supabase
    .from('brands')
    .select('id, name')
    .eq('is_active', true)
    .order('name');

  if (error) {
    console.error('Error fetching brands:', error);
    throw error;
  }

  return data || [];
}

/**
 * Fetch all active warehouses (legacy function, use getAllWarehouses)
 * @returns Array of warehouse objects
 */
export async function fetchWarehouses(): Promise<{ id: string; name: string }[]> {
  const { data, error } = await supabase
    .from('warehouses')
    .select('id, name')
    .eq('is_active', true)
    .order('name');

  if (error) {
    console.error('Error fetching warehouses:', error);
    throw error;
  }

  return data || [];
}

/**
 * Get brand ID by name, create if doesn't exist
 * @param brandName - The brand name
 * @returns The brand UUID
 */
export async function getOrCreateBrand(brandName: string): Promise<string> {
  // Validate brand name - don't create brands with empty or whitespace-only names
  if (!brandName || !brandName.trim()) {
    throw new Error('Brand name is required');
  }
  
  const trimmedName = brandName.trim();
  
  // Try to find existing brand
  const { data: existing } = await supabase
    .from('brands')
    .select('id')
    .ilike('name', trimmedName)
    .single();

  if (existing) {
    return existing.id;
  }

  // Create new brand
  const slug = trimmedName.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
  
  // Validate slug is not empty
  if (!slug) {
    throw new Error('Invalid brand name - could not generate slug');
  }
  
  const { data: newBrand, error } = await supabase
    .from('brands')
    .insert({ name: trimmedName, slug })
    .select()
    .single();

  if (error) {
    console.error('Error creating brand:', error);
    throw error;
  }

  return newBrand.id;
}

/**
 * Ensure a default "General" brand exists in the database
 * @returns The brand ID for the General brand
 */
export async function ensureDefaultBrand(): Promise<string> {
  // Try to find existing General brand
  const { data: existing } = await supabase
    .from('brands')
    .select('id')
    .ilike('name', 'General')
    .single();

  if (existing) {
    return existing.id;
  }

  // Create General brand
  const { data: newBrand, error } = await supabase
    .from('brands')
    .insert({ name: 'General', slug: 'general' })
    .select()
    .single();

  if (error) {
    console.error('Error creating General brand:', error);
    throw error;
  }

  return newBrand.id;
}

/**
 * Fetch inventory for a specific product across all locations
 * @param productId - The product UUID
 * @returns Array of inventory records
 */
export async function fetchProductInventory(productId: string): Promise<Inventory[]> {
  const { data, error } = await supabase
    .from('inventory')
    .select('*')
    .eq('product_id', productId);

  if (error) {
    console.error('Error fetching inventory:', error);
    throw error;
  }

  return data || [];
}

/**
 * Update inventory for a product at a specific warehouse
 * @param productId - The product UUID
 * @param warehouseId - The warehouse UUID
 * @param quantity - The new quantity
 * @deprecated Use addProductQuantity, removeProductQuantity, or adjustProductQuantity instead
 */
export async function updateInventory(
  productId: string, 
  warehouseId: string, 
  quantity: number
): Promise<void> {
  await setInventoryQuantityAtLocation(
    productId,
    'warehouse',
    warehouseId,
    quantity
  );
}

/**
 * Update low stock threshold for inventory
 * @param productId - The product UUID
 * @param warehouseId - The warehouse UUID
 * @param reorderLevel - The new reorder level
 * @deprecated Use updateReorderLevel with location support instead
 */
export async function updateReorderLevelLegacy(
  productId: string,
  warehouseId: string,
  reorderLevel: number
): Promise<void> {
  const { error } = await supabase
    .from('inventory')
    .update({ reorder_level: reorderLevel })
    .eq('product_id', productId)
    .eq('warehouse_id', warehouseId);

  if (error) {
    console.error('Error updating reorder level:', error);
    throw error;
  }
}

/**
 * Subscribe to product changes (real-time updates)
 * @param callback - Function to call when products change
 * @returns The subscription object
 */
export function subscribeToProducts(callback: (products: LocalProduct[]) => void) {
  return supabase
    .channel('products-changes')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'products' },
      async () => {
        const products = await fetchProducts();
        callback(products);
      }
    )
    .subscribe();
}

/**
 * Get total warehouse quantity for a product across all warehouses
 * @param productId - The product UUID
 * @returns Total quantity across all warehouses
 */
export async function getWarehouseQuantity(productId: string): Promise<number> {
  const { data, error } = await supabase
    .from('inventory')
    .select('quantity_available')
    .eq('product_id', productId)
    .eq('location_type', 'warehouse');

  if (error) {
    console.error('Error fetching warehouse quantity:', error);
    throw error;
  }

  return (data || []).reduce((sum, item) => sum + (item.quantity_available || 0), 0);
}

/**
 * Get total store quantity for a product across all stores
 * @param productId - The product UUID
 * @returns Total quantity across all stores
 */
export async function getStoreQuantity(productId: string): Promise<number> {
  const { data, error } = await supabase
    .from('inventory')
    .select('quantity_available')
    .eq('product_id', productId)
    .eq('location_type', 'store');

  if (error) {
    console.error('Error fetching store quantity:', error);
    throw error;
  }

  return (data || []).reduce((sum, item) => sum + (item.quantity_available || 0), 0);
}

// ============================================
// BULK IMPORT FUNCTIONS
// ============================================

/**
 * Data type for bulk import
 */
export interface BulkImportProduct {
  barcode?: string;
  name?: string;
  brand?: string;
  price?: number;
  description?: string;
  // Inventory quantities per location
  warehouse_qty?: { [warehouseCode: string]: number };
  store_qty?: { [storeCode: string]: number };
}

/**
 * Import result for a single product
 */
export interface ImportResult {
  success: boolean;
  product: BulkImportProduct;
  productId?: string;
  error?: string;
  rowNumber: number;
}

/**
 * Summary of bulk import operation
 */
export interface ImportSummary {
  totalRows: number;
  successCount: number;
  failedCount: number;
  skippedCount: number;
  results: ImportResult[];
  errors: Array<{ rowNumber: number; message: string; data: BulkImportProduct }>;
}

/**
 * Validate a single product for import
 * @param product - The product data to validate
 * @param rowNumber - The row number in the source file
 * @returns Object with isValid flag and error message if invalid
 */
export function validateImportProduct(
  product: BulkImportProduct,
  rowNumber: number
): { isValid: boolean; error?: string } {
  // Validate barcode (required, max 100 chars, no special chars)
  if (!product.barcode || product.barcode.trim() === '') {
    return { isValid: false, error: `Rreshti ${rowNumber}: Barkodi eshte i detyrueshem` };
  }
  if (product.barcode.length > 100) {
    return { isValid: false, error: `Rreshti ${rowNumber}: Barkodi nuk duhet te jete me i gjate se 100 karaktere` };
  }
  if (!/^[a-zA-Z0-9-_]+$/.test(product.barcode)) {
    return { isValid: false, error: `Rreshti ${rowNumber}: Barkodi mund te permbaje vetem shkronja, numra, (-) dhe (_)` };
  }

  // Validate name (required, max 255 chars)
  if (!product.name || product.name.trim() === '') {
    return { isValid: false, error: `Rreshti ${rowNumber}: Emri i produktit eshte i detyrueshem` };
  }
  if (product.name.length > 255) {
    return { isValid: false, error: `Rreshti ${rowNumber}: Emri i produktit nuk duhet te jete me i gjate se 255 karaktere` };
  }

  // Validate brand (optional, max 100 chars)
  if (product.brand && product.brand.length > 100) {
    return { isValid: false, error: `Rreshti ${rowNumber}: Marka nuk duhet te jete me e gjate se 100 karaktere` };
  }

  // Validate price (required, must be positive number)
  if (product.price === undefined || product.price === null) {
    return { isValid: false, error: `Rreshti ${rowNumber}: Cmimi eshte i detyrueshem` };
  }
  const priceNum = typeof product.price === 'string' ? parseFloat(product.price) : product.price;
  if (isNaN(priceNum) || priceNum < 0) {
    return { isValid: false, error: `Rreshti ${rowNumber}: Cmimi duhet te jete nje numer pozitiv` };
  }
  if (priceNum > 9999999.99) {
    return { isValid: false, error: `Rreshti ${rowNumber}: Cmimi nuk mund te jete me i madh se 9,999,999.99` };
  }

  // Validate description (optional, max 500 chars)
  if (product.description && product.description.length > 500) {
    return { isValid: false, error: `Rreshti ${rowNumber}: Pershkrimi nuk duhet te jete me i gjate se 500 karaktere` };
  }

  // Validate warehouse quantities
  if (product.warehouse_qty) {
    for (const [warehouse, qty] of Object.entries(product.warehouse_qty)) {
      if (typeof qty !== 'number' || !Number.isInteger(qty) || qty < 0) {
        return { isValid: false, error: `Rreshti ${rowNumber}: Sasia per magazinen '${warehouse}' duhet te jete numer i plote pozitiv` };
      }
    }
  }

  // Validate store quantities
  if (product.store_qty) {
    for (const [store, qty] of Object.entries(product.store_qty)) {
      if (typeof qty !== 'number' || !Number.isInteger(qty) || qty < 0) {
        return { isValid: false, error: `Rreshti ${rowNumber}: Sasia per dyqanin '${store}' duhet te jete numer i plote pozitiv` };
      }
    }
  }

  return { isValid: true };
}

/**
 * Process a single product import
 * @param product - The product data to import
 * @param warehouses - Available warehouses
 * @param stores - Available stores
 * @returns ImportResult with success/error status
 */
async function processSingleProductImport(
  product: BulkImportProduct,
  warehouses: Warehouse[],
  stores: Store[]
): Promise<ImportResult> {
  try {
    // Create the product
    const newProduct = await addProduct({
      name: product.name!,
      barcode: product.barcode!,
      brand: product.brand || 'General',
      price: typeof product.price === 'string' ? parseFloat(product.price) : product.price!,
      stock: 0,
      lowStockThreshold: 10,
      description: product.description,
    });

    // Add inventory for warehouses
    if (product.warehouse_qty) {
      for (const [warehouseCode, qty] of Object.entries(product.warehouse_qty)) {
        const warehouse = warehouses.find(w => w.code === warehouseCode || w.name === warehouseCode);
        if (warehouse && qty > 0) {
          await addProductQuantity(newProduct.id, 'warehouse', warehouse.id, qty);
        }
      }
    }

    // Add inventory for stores
    if (product.store_qty) {
      for (const [storeCode, qty] of Object.entries(product.store_qty)) {
        const store = stores.find(s => s.code === storeCode || s.name === storeCode);
        if (store && qty > 0) {
          await addProductQuantity(newProduct.id, 'store', store.id, qty);
        }
      }
    }

    return {
      success: true,
      product,
      productId: newProduct.id,
      rowNumber: 0,
    };
  } catch (err: any) {
    return {
      success: false,
      product,
      error: err.message || 'Gabim i panjohur gjate importit',
      rowNumber: 0,
    };
  }
}

/**
 * Bulk import products from an array with chunked processing
 * @param products - Array of products to import
 * @param warehouses - Available warehouses
 * @param stores - Available stores
 * @param onProgress - Optional progress callback (called after each chunk)
 * @param chunkSize - Number of products to process per batch (default 50)
 * @returns ImportSummary with results and statistics
 */
export async function bulkImportProducts(
  products: BulkImportProduct[],
  warehouses: Warehouse[],
  stores: Store[],
  onProgress?: (progress: { processed: number; total: number; currentChunk: number; totalChunks: number }) => void,
  chunkSize: number = 50
): Promise<ImportSummary> {
  const summary: ImportSummary = {
    totalRows: products.length,
    successCount: 0,
    failedCount: 0,
    skippedCount: 0,
    results: [],
    errors: [],
  };

  // Validate all products first
  const validProducts: Array<{ product: BulkImportProduct; rowNumber: number }> = [];
  
  for (let i = 0; i < products.length; i++) {
    const validation = validateImportProduct(products[i], i + 2); // +2 because of header row
    if (!validation.isValid) {
      summary.skippedCount++;
      summary.errors.push({
        rowNumber: i + 2,
        message: validation.error!,
        data: products[i],
      });
    } else {
      validProducts.push({ product: products[i], rowNumber: i + 2 });
    }
  }

  if (validProducts.length === 0) {
    return summary;
  }

  // Process in chunks
  const totalChunks = Math.ceil(validProducts.length / chunkSize);
  
  for (let chunkIndex = 0; chunkIndex < totalChunks; chunkIndex++) {
    const startIndex = chunkIndex * chunkSize;
    const endIndex = Math.min(startIndex + chunkSize, validProducts.length);
    const chunk = validProducts.slice(startIndex, endIndex);
    
    // Process chunk with Promise.allSettled for error recovery
    const chunkResults = await Promise.allSettled(
      chunk.map(async ({ product, rowNumber }) => {
        const result = await processSingleProductImport(product, warehouses, stores);
        result.rowNumber = rowNumber;
        return result;
      })
    );

    // Process results
    for (let i = 0; i < chunkResults.length; i++) {
      const settleResult = chunkResults[i];
      const { product, rowNumber } = chunk[i];
      
      if (settleResult.status === 'fulfilled') {
        const result = settleResult.value;
        summary.results.push(result);
        if (result.success) {
          summary.successCount++;
        } else {
          summary.failedCount++;
          summary.errors.push({
            rowNumber,
            message: result.error || 'Gabim i panjohur',
            data: product,
          });
        }
      } else {
        // Promise was rejected
        summary.failedCount++;
        summary.errors.push({
          rowNumber,
          message: settleResult.reason?.message || 'Gabim i panjohur',
          data: product,
        });
      }
    }

    // Report progress
    const processed = (chunkIndex + 1) * chunkSize;
    if (onProgress) {
      onProgress({
        processed: Math.min(processed, validProducts.length),
        total: validProducts.length,
        currentChunk: chunkIndex + 1,
        totalChunks,
      });
    }

    // Small delay between chunks to prevent rate limiting
    if (chunkIndex < totalChunks - 1) {
      await new Promise(resolve => setTimeout(resolve, 100));
    }
  }

  return summary;
}

/**
 * Parse CSV data to bulk import format
 * @param csvText - The CSV text content
 * @param warehouseColumns - Map of warehouse codes to column headers
 * @param storeColumns - Map of store codes to column headers
 * @returns Array of BulkImportProduct
 */
export function parseCSVToImportProducts(
  csvText: string,
  warehouseColumns?: { [code: string]: string },
  storeColumns?: { [code: string]: string }
): BulkImportProduct[] {
  const lines = csvText.split('\n').filter(line => line.trim());
  if (lines.length < 2) {
    throw new Error('CSV duhet te permbaje te pakten nje rresht titulli dhe nje rresht te dhenash');
  }

  // Parse header
  const header = lines[0].split(',').map(h => h.trim().replace(/^"|"$/g, ''));
  
  // Create column index map (case-insensitive)
  const columnMap: { [key: string]: number } = {
    barcode: -1,
    name: -1,
    brand: -1,
    price: -1,
    description: -1
  };

  header.forEach((h, index) => {
    const lowerH = h.toLowerCase();
    if (lowerH === 'barkodi' || lowerH === 'barcode' || lowerH === 'sku') {
      columnMap['barcode'] = index;
    }
    if (lowerH === 'emri' || lowerH === 'name' || lowerH === 'product_name') {
      columnMap['name'] = index;
    }
    if (lowerH === 'marka' || lowerH === 'brand') {
      columnMap['brand'] = index;
    }
    if (lowerH === 'cmimi' || lowerH === 'price' || lowerH === 'base_price') {
      columnMap['price'] = index;
    }
    if (lowerH === 'pershkrimi' || lowerH === 'description' || lowerH === 'short_description') {
      columnMap['description'] = index;
    }
  });

  // Add warehouse columns
  if (warehouseColumns) {
    for (const [code, colName] of Object.entries(warehouseColumns)) {
      const colIndex = header.findIndex(h => h.toLowerCase() === colName.toLowerCase());
      if (colIndex >= 0) {
        columnMap[`warehouse_${code}`] = colIndex;
      }
    }
  }

  // Add store columns
  if (storeColumns) {
    for (const [code, colName] of Object.entries(storeColumns)) {
      const colIndex = header.findIndex(h => h.toLowerCase() === colName.toLowerCase());
      if (colIndex >= 0) {
        columnMap[`store_${code}`] = colIndex;
      }
    }
  }

  // Check required columns
  if (columnMap['barcode'] < 0) {
    throw new Error('Kolona "Barkodi" nuk u gjet ne CSV');
  }
  if (columnMap['name'] < 0) {
    throw new Error('Kolona "Emri" nuk u gjet ne CSV');
  }
  if (columnMap['price'] < 0) {
    throw new Error('Kolona "Cmimi" nuk u gjet ne CSV');
  }

  // Parse data rows
  const products: BulkImportProduct[] = [];
  
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    
    // Handle CSV parsing with quoted values
    const values = parseCSVLine(line);
    
    const product: BulkImportProduct = {};
    
    if (columnMap['barcode'] >= 0 && values[columnMap['barcode']]) {
      product.barcode = values[columnMap['barcode']].trim();
    }
    if (columnMap['name'] >= 0 && values[columnMap['name']]) {
      product.name = values[columnMap['name']].trim();
    }
    if (columnMap['brand'] >= 0 && values[columnMap['brand']]) {
      product.brand = values[columnMap['brand']].trim();
    }
    if (columnMap['price'] >= 0 && values[columnMap['price']]) {
      const priceStr = values[columnMap['price']].trim().replace(/[^0-9.]/g, '');
      product.price = parseFloat(priceStr) || 0;
    }
    if (columnMap['description'] >= 0 && values[columnMap['description']]) {
      product.description = values[columnMap['description']].trim();
    }

    // Parse warehouse quantities
    product.warehouse_qty = {};
    product.store_qty = {};
    
    for (const [key, colIndex] of Object.entries(columnMap)) {
      if (key.startsWith('warehouse_') && colIndex >= 0 && values[colIndex]) {
        const warehouseCode = key.replace('warehouse_', '');
        const qty = parseInt(values[colIndex].trim()) || 0;
        if (qty > 0) {
          product.warehouse_qty![warehouseCode] = qty;
        }
      }
      if (key.startsWith('store_') && colIndex >= 0 && values[colIndex]) {
        const storeCode = key.replace('store_', '');
        const qty = parseInt(values[colIndex].trim()) || 0;
        if (qty > 0) {
          product.store_qty![storeCode] = qty;
        }
      }
    }

    // Clean up empty quantity objects
    if (Object.keys(product.warehouse_qty!).length === 0) {
      delete product.warehouse_qty;
    }
    if (Object.keys(product.store_qty!).length === 0) {
      delete product.store_qty;
    }

    products.push(product);
  }

  return products;
}

/**
 * Parse a CSV line handling quoted values
 */
function parseCSVLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    
    if (char === '"') {
      inQuotes = !inQuotes;
    } else if (char === ',' && !inQuotes) {
      result.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  
  result.push(current);
  return result;
}

/**
 * Generate import template CSV
 * @param includeInventory - Whether to include inventory columns
 * @param warehouses - Available warehouses
 * @param stores - Available stores
 * @returns CSV content for the template
 */
export function generateImportTemplate(
  includeInventory: boolean = false,
  warehouses: Warehouse[] = [],
  stores: Store[] = []
): string {
  const headers = ['Barkodi', 'Emri', 'Marka', 'Cmimi', 'Pershkrimi'];
  
  // Add warehouse inventory columns
  if (includeInventory) {
    warehouses.forEach(w => {
      headers.push(`Stoku_${w.name}`);
    });
    stores.forEach(s => {
      headers.push(`Stoku_${s.name}`);
    });
  }

  const examples: string[][] = [
    ['800000001', 'Ushqim per qen Monge Adult', 'Monge', '25.50', 'Ushqim cilesor per qen te rritur'],
    ['800000002', 'Ushqim per mace Amtra', 'Amtra', '18.00', 'Ushqim per mace adulte'],
  ];

  // Add inventory quantities to examples
  if (includeInventory && warehouses.length > 0) {
    examples[0].push('100'); // First warehouse
    if (stores.length > 0) {
      examples[0].push('25'); // First store
    }
  }

  const csvLines = [headers.join(','), ...examples.map(row => row.join(','))];
  return csvLines.join('\n');
}

/**
 * Export products to CSV format
 */
export function exportProductsToCSV(
  products: LocalProduct[],
  warehouses: Warehouse[],
  stores: Store[],
  inventoryData: { [productId: string]: Inventory[] }
): string {
  const headers = ['Barkodi', 'Emri', 'Marka', 'Cmimi'];
  warehouses.forEach(w => headers.push(`Stoku_${w.name}`));
  stores.forEach(s => headers.push(`Stoku_${s.name}`));
  headers.push('Totali');

  const rows = products.map(p => {
    const inv = inventoryData[p.id] || [];
    const warehouseQuantities: { [key: string]: number } = {};
    const storeQuantities: { [key: string]: number } = {};
    let total = 0;

    inv.forEach(record => {
      if (record.location_type === 'warehouse') {
        const warehouse = warehouses.find(w => w.id === record.warehouse_id);
        if (warehouse) {
          warehouseQuantities[warehouse.name] = (warehouseQuantities[warehouse.name] || 0) + record.quantity_available;
        }
      } else {
        const store = stores.find(s => s.id === record.store_id);
        if (store) {
          storeQuantities[store.name] = (storeQuantities[store.name] || 0) + record.quantity_available;
        }
      }
      total += record.quantity_available;
    });

    const row: string[] = [
      `"${(p.barcode || '').replace(/"/g, '""')}"`,
      `"${p.name.replace(/"/g, '""')}"`,
      `"${(p.brand || '').replace(/"/g, '""')}"`,
      p.price.toString(),
    ];

    warehouses.forEach(w => {
      row.push(warehouseQuantities[w.name]?.toString() || '0');
    });

    stores.forEach(s => {
      row.push(storeQuantities[s.name]?.toString() || '0');
    });

    row.push(total.toString());
    return row.join(',');
  });

  return [headers.join(','), ...rows].join('\n');
}
