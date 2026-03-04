/**
 * Image Import Service
 * 
 * Provides functionality to import images from external URLs and re-upload existing images.
 * Uses the existing Supabase client from lib/supabase.ts
 */

import { supabase } from './supabase';
import { 
  uploadProductImage, 
  deleteProductImage, 
  ensureProductsBucketExists 
} from './products';
import type { ProductImage } from '../types/supabase';

// ============================================
// CONSTANTS & TYPES
// ============================================

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB
const STORAGE_BUCKET = 'products';

export interface ImportImageOptions {
  altText?: string;
  isPrimary?: boolean;
  sortOrder?: number;
}

export interface ImportResult {
  success: boolean;
  image?: ProductImage;
  error?: string;
}

export interface BulkImportResult {
  total: number;
  successful: number;
  failed: number;
  images: ProductImage[];
  errors: Array<{ url: string; error: string }>;
}

// ============================================
// HELPER FUNCTIONS
// ============================================

/**
 * Validate that the content type is an allowed image type
 */
function isValidImageType(contentType: string | null): boolean {
  if (!contentType) return false;
  return ALLOWED_IMAGE_TYPES.some(type => 
    contentType.toLowerCase().includes(type.split('/')[1]) || 
    contentType.toLowerCase() === type
  );
}

/**
 * Get the file extension from a URL
 */
function getFileExtensionFromUrl(url: string): string {
  try {
    const urlObj = new URL(url);
    const pathname = urlObj.pathname;
    const ext = pathname.split('.').pop()?.toLowerCase() || 'jpg';
    
    // Map extensions to MIME types
    const extToMime: Record<string, string> = {
      'jpg': 'image/jpeg',
      'jpeg': 'image/jpeg',
      'png': 'image/png',
      'webp': 'image/webp',
      'gif': 'image/gif',
    };
    
    return extToMime[ext] || 'image/jpeg';
  } catch {
    return 'image/jpeg';
  }
}

/**
 * Get file extension from MIME type
 */
function getExtensionFromMimeType(mimeType: string): string {
  const mimeToExt: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'image/gif': 'gif',
  };
  return mimeToExt[mimeType] || 'jpg';
}

/**
 * Generate a unique filename for the uploaded image
 */
function generateUniqueFilename(productId: string, mimeType: string): string {
  const timestamp = Date.now();
  const randomSuffix = Math.random().toString(36).substring(2, 8);
  const extension = getExtensionFromMimeType(mimeType);
  // Path format: uploads/public/filename - second folder must be 'public' to match RLS policies
  return `uploads/public/${productId}-${timestamp}-${randomSuffix}.${extension}`;
}

/**
 * Extract filename from storage URL
 */
function extractFilenameFromStorageUrl(url: string): string | null {
  try {
    const urlParts = url.split('/');
    const bucketIndex = urlParts.indexOf(STORAGE_BUCKET);
    if (bucketIndex === -1) return null;
    return urlParts.slice(bucketIndex + 1).join('/');
  } catch {
    return null;
  }
}

// ============================================
// IMAGE IMPORT FUNCTIONS
// ============================================

/**
 * Import a single image from an external URL and upload to Supabase Storage
 * 
 * @param imageUrl - The external URL of the image to import
 * @param productId - The product ID to associate with the image
 * @param options - Optional settings (altText, isPrimary)
 * @returns The created ProductImage record
 * @throws Error if import fails
 */
export async function importImageFromUrl(
  imageUrl: string,
  productId: string,
  options?: ImportImageOptions
): Promise<ProductImage> {
  console.log('[DEBUG] Starting image import from URL:', imageUrl);
  
  // Validate URL
  if (!imageUrl || !imageUrl.trim()) {
    throw new Error('URL e imazhit është e zbrazët');
  }
  
  try {
    new URL(imageUrl);
  } catch {
    throw new Error('URL e imazhit është e pavlefshme');
  }
  
  // Ensure products bucket exists
  await ensureProductsBucketExists();
  
  // Fetch the image from the external URL
  console.log('[DEBUG] Fetching image from external URL...');
  
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 30000);
  
  const response = await fetch(imageUrl, {
    method: 'GET',
    signal: controller.signal,
    headers: {
      'Accept': ALLOWED_IMAGE_TYPES.join(', '),
    },
  });
  
  clearTimeout(timeoutId);
  
  if (!response.ok) {
    const errorMessage = response.status === 403 
      ? 'Qasja në URL u refuzua. Mund të ketë kufizime CORS ose autentikimi kërkohet.'
      : response.status === 404
      ? 'Imazhi nuk u gjet në URL-në e dhënë.'
      : `Dështoi të marrë imazhin: Status ${response.status}`;
    throw new Error(errorMessage);
  }
  
  const contentType = response.headers.get('content-type');
  
  // Validate content type
  if (!isValidImageType(contentType)) {
    throw new Error(
      `Lloji i skedarit "${contentType || 'i panjohur'}" nuk mbështetet. ` +
      `Lejohen vetëm: JPG, PNG, WebP, GIF`
    );
  }
  
  // Convert response to blob
  const blob = await response.blob();
  
  // Validate file size
  if (blob.size > MAX_FILE_SIZE) {
    throw new Error(
      `Imazhi është shumë i madh (${(blob.size / 1024 / 1024).toFixed(2)}MB). ` +
      `Maksimumi është 5MB`
    );
  }
  
  // Generate unique filename
  const filename = generateUniqueFilename(productId, contentType);
  
  console.log('[DEBUG] Uploading to Supabase Storage:', filename);
  
  // Upload to Supabase Storage
  const { data: uploadData, error: uploadError } = await supabase.storage
    .from(STORAGE_BUCKET)
    .upload(filename, blob, {
      contentType,
      cacheControl: '31536000', // 1 year cache
      upsert: false,
    });
  
  if (uploadError) {
    console.error('[ERROR] Storage upload failed:', uploadError);
    throw new Error(`Dështoi të ngarkojë imazhin në storage: ${uploadError.message}`);
  }
  
  // Get public URL
  const { data: publicUrlData } = supabase.storage
    .from(STORAGE_BUCKET)
    .getPublicUrl(filename);
  
  const imageUrlValue = publicUrlData.publicUrl;
  
  console.log('[DEBUG] Image uploaded successfully:', imageUrlValue);
  
  // Get the current max sort_order for this product
  const { data: existingImages } = await supabase
    .from('product_images')
    .select('sort_order')
    .eq('product_id', productId)
    .order('sort_order', { ascending: false })
    .limit(1);
  
  const nextSortOrder = (existingImages?.[0]?.sort_order ?? -1) + 1;
  
  // If setting as primary, unset other primary images for this product
  if (options?.isPrimary) {
    await supabase
      .from('product_images')
      .update({ is_primary: false })
      .eq('product_id', productId);
  }
  
  // Create the product_images record using the database function that bypasses RLS
  const { data: insertedId, error: rpcError } = await supabase.rpc('insert_product_image', {
    p_product_id: productId,
    p_image_url: imageUrlValue,
    p_alt_text: options?.altText || `Imazh i importuar nga URL`,
    p_sort_order: nextSortOrder,
    p_is_primary: options?.isPrimary ?? (existingImages?.length === 0),
    p_file_size: blob.size,
    p_file_type: contentType
  });

  if (rpcError) {
    // Try to clean up the uploaded file if database insert fails
    console.error('[ERROR] Database insert failed:', rpcError);
    const cleaned = await deleteProductImage(imageUrlValue);
    if (!cleaned) {
      console.warn('[WARN] Failed to clean up uploaded file after database error');
    }
    throw new Error(`Dështoi të ruajë regjistrin e imazhit: ${rpcError.message}`);
  }
  
  // Fetch the inserted record
  const { data: imageRecord, error: fetchError } = await supabase
    .from('product_images')
    .select('*')
    .eq('id', insertedId)
    .single();

  if (fetchError) {
    console.error('[ERROR] Failed to fetch inserted image:', fetchError);
    throw new Error(`Dështoi të marrë imazhin e insertuar: ${fetchError.message}`);
  }
  
  console.log('[DEBUG] Image import completed successfully:', imageRecord.id);
  return imageRecord;
}

/**
 * Bulk import multiple images from URLs
 * Processes each URL sequentially and handles errors gracefully
 * 
 * @param urls - Array of image URLs to import
 * @param productId - The product ID to associate with the images
 * @returns BulkImportResult with success/failure counts and all images/errors
 */
export async function bulkImportImages(
  urls: string[],
  productId: string
): Promise<BulkImportResult> {
  console.log('[DEBUG] Starting bulk import for', urls.length, 'URLs');
  
  const result: BulkImportResult = {
    total: urls.length,
    successful: 0,
    failed: 0,
    images: [],
    errors: [],
  };
  
  if (urls.length === 0) {
    return result;
  }
  
  // Process each URL sequentially
  for (const url of urls) {
    try {
      const image = await importImageFromUrl(url.trim(), productId);
      result.successful++;
      result.images.push(image);
      console.log('[DEBUG] Successfully imported:', url);
    } catch (error: any) {
      result.failed++;
      result.errors.push({
        url,
        error: error.message || 'Gabim i panjohur gjatë importimit',
      });
      console.warn('[WARN] Failed to import image:', url, error.message);
      // Continue with next URL (graceful error handling)
    }
  }
  
  console.log('[DEBUG] Bulk import completed:', 
    result.successful, 'successful,', result.failed, 'failed');
  
  return result;
}

/**
 * Re-upload an existing image (useful for replacing/updating)
 * 
 * @param existingImageId - The ID of the existing image record to replace
 * @param newFileOrUrl - Either a File object or a URL string to import
 * @param options - Optional settings for the new image
 * @returns The updated ProductImage record
 * @throws Error if re-upload fails
 */
export async function reuploadExistingImage(
  existingImageId: string,
  newFileOrUrl: File | string,
  options?: {
    altText?: string;
    isPrimary?: boolean;
    sortOrder?: number;
  }
): Promise<ProductImage> {
  console.log('[DEBUG] Starting image re-upload for:', existingImageId);
  
  // Get the existing image record
  const { data: existingImage, error: fetchError } = await supabase
    .from('product_images')
    .select('*')
    .eq('id', existingImageId)
    .single();
  
  if (fetchError) {
    console.error('[ERROR] Failed to fetch existing image:', fetchError);
    throw new Error(`Nuk u gjet imazhi ekzistues: ${fetchError.message}`);
  }
  
  let newImageUrl: string;
  let newFileSize: number | null = null;
  let newFileType: string | null = null;
  
  // Handle File upload
  if (newFileOrUrl instanceof File) {
    const file = newFileOrUrl;
    
    // Validate file
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      throw new Error(
        `Lloji i skedarit "${file.type}" nuk mbështetet. ` +
        `Lejohen vetëm: JPG, PNG, WebP, GIF`
      );
    }
    
    if (file.size > MAX_FILE_SIZE) {
      throw new Error(
        `Imazhi është shumë i madh (${(file.size / 1024 / 1024).toFixed(2)}MB). ` +
        `Maksimumi është 5MB`
      );
    }
    
    // Upload the new file
    newImageUrl = await uploadProductImage(file, existingImage.product_id);
    newFileSize = file.size;
    newFileType = file.type;
  } 
  // Handle URL import
  else {
    // Import from URL
    const importedImage = await importImageFromUrl(
      newFileOrUrl,
      existingImage.product_id,
      { isPrimary: options?.isPrimary }
    );
    newImageUrl = importedImage.image_url;
    newFileSize = importedImage.file_size;
    newFileType = importedImage.file_type;
  }
  
  // Delete the old image from storage (only if we successfully uploaded a new one)
  if (existingImage.image_url && existingImage.image_url !== newImageUrl) {
    const deleted = await deleteProductImage(existingImage.image_url);
    if (!deleted) {
      console.warn('[WARN] Failed to delete old image from storage, proceeding with update');
    }
  }
  
  // If setting as primary, unset other primary images for this product
  if (options?.isPrimary) {
    await supabase
      .from('product_images')
      .update({ is_primary: false })
      .eq('product_id', existingImage.product_id);
  }
  
  // Update the image record using the database function that bypasses RLS
  const { error: updateError } = await supabase.rpc('update_product_image', {
    p_image_id: existingImageId,
    p_alt_text: options?.altText ?? existingImage.alt_text,
    p_sort_order: options?.sortOrder ?? existingImage.sort_order,
    p_is_primary: options?.isPrimary ?? existingImage.is_primary
  });

  if (updateError) {
    // Try to clean up the new uploaded file if database update fails
    console.error('[ERROR] Database update failed:', updateError);
    const cleaned = await deleteProductImage(newImageUrl);
    if (!cleaned) {
      console.warn('[WARN] Failed to clean up new uploaded file after database error');
    }
    throw new Error(`Dështoi të përditësojë regjistrin e imazhit: ${updateError.message}`);
  }
  
  // Fetch the updated record
  const { data: updatedImage, error: fetchUpdatedError } = await supabase
    .from('product_images')
    .select('*')
    .eq('id', existingImageId)
    .single();

  if (fetchUpdatedError) {
    console.error('[ERROR] Failed to fetch updated image:', fetchUpdatedError);
    throw new Error(`Dështoi të marrë imazhin e përditësuar: ${fetchUpdatedError.message}`);
  }
  
  console.log('[DEBUG] Image re-upload completed successfully:', updatedImage.id);
  return updatedImage;
}

// ============================================
// ADDITIONAL HELPER FUNCTIONS
// ============================================

/**
 * Import image from URL with simplified interface
 * Useful for quick imports without options
 */
export async function quickImportFromUrl(
  imageUrl: string,
  productId: string
): Promise<ImportResult> {
  try {
    const image = await importImageFromUrl(imageUrl, productId);
    return { success: true, image };
  } catch (error: any) {
    return { 
      success: false, 
      error: error.message || 'Gabim gjatë importimit të imazhit' 
    };
  }
}

/**
 * Check if an image URL is accessible (for validation)
 */
export async function validateImageUrl(imageUrl: string): Promise<{
  valid: boolean;
  accessible: boolean;
  contentType?: string;
  fileSize?: number;
  error?: string;
}> {
  try {
    new URL(imageUrl);
  } catch {
    return { valid: false, accessible: false, error: 'URL e pavlefshme' };
  }
  
  try {
    const response = await fetch(imageUrl, { method: 'HEAD' });
    
    if (!response.ok) {
      return { 
        valid: false, 
        accessible: false, 
        error: `URL nuk është e aksesueshme (Status: ${response.status})` 
      };
    }
    
    const contentType = response.headers.get('content-type');
    const fileSize = response.headers.get('content-length');
    
    if (!isValidImageType(contentType)) {
      return { 
        valid: false, 
        accessible: true, 
        contentType: contentType || undefined,
        error: `Lloji i skedarit "${contentType}" nuk mbështetet` 
      };
    }
    
    return {
      valid: true,
      accessible: true,
      contentType: contentType || undefined,
      fileSize: fileSize ? parseInt(fileSize) : undefined,
    };
  } catch (error: any) {
    return { 
      valid: false, 
      accessible: false, 
      error: error.message || 'Gabim gjatë validimit të URL-së' 
    };
  }
}

export default {
  importImageFromUrl,
  bulkImportImages,
  reuploadExistingImage,
  quickImportFromUrl,
  validateImageUrl,
};
