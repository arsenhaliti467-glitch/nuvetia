/**
 * Storage Upload Functions
 * Handles file uploads to Supabase storage with proper path validation
 */

import { createClient } from '@supabase/supabase-js';
import { validateAndStandardizePath, safeValidatePath, ValidationResult } from './storage-validation';

// Initialize Supabase client
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

export const supabase = (supabaseUrl && supabaseAnonKey)
  ? createClient(supabaseUrl, supabaseAnonKey)
  : null;

/**
 * Bucket name for product images
 */
export const PRODUCT_BUCKET = 'products';

/**
 * Result type for upload operations
 */
export interface UploadResult {
  success: boolean;
  path?: string;
  url?: string;
  error?: string;
}

/**
 * File type accepted for uploads
 */
export type UploadableFile = File | Blob;

/**
 * Uploads a file to Supabase storage with path validation
 * @param file - The file to upload
 * @param filename - The desired filename (will be validated and standardized)
 * @param bucket - The storage bucket name (defaults to 'products')
 * @returns Promise<UploadResult> with success status and path/url or error message
 */
export async function uploadProductImage(
  file: UploadableFile,
  filename: string,
  bucket: string = PRODUCT_BUCKET
): Promise<UploadResult> {
  // Validate the filename
  const validationResult = safeValidatePath(filename);
  
  if (!validationResult.success) {
    return {
      success: false,
      error: validationResult.error
    };
  }

  const standardizedPath = validationResult.path!;

  // Check if Supabase client is available
  if (!supabase) {
    return {
      success: false,
      error: 'Supabase client not initialized. Check environment variables.'
    };
  }

  try {
    // Validate file
    if (!file || file.size === 0) {
      return {
        success: false,
        error: 'File is empty or not provided'
      };
    }

    // Validate file type (must be image)
    if (!file.type.startsWith('image/')) {
      return {
        success: false,
        error: 'File must be an image type'
      };
    }

    // Check file size (e.g., 5MB limit)
    const maxSizeInBytes = 5 * 1024 * 1024;
    if (file.size > maxSizeInBytes) {
      return {
        success: false,
        error: `File size exceeds maximum allowed size of ${maxSizeInBytes / (1024 * 1024)}MB`
      };
    }

    // Upload the file to Supabase storage
    const { data, error } = await supabase.storage
      .from(bucket)
      .upload(standardizedPath, file, {
        cacheControl: '3600',
        upsert: false, // Don't overwrite existing files
        contentType: file.type
      });

    if (error) {
      return {
        success: false,
        error: `Upload failed: ${error.message}`
      };
    }

    // Get the public URL
    const { data: publicUrlData } = supabase.storage
      .from(bucket)
      .getPublicUrl(standardizedPath);

    return {
      success: true,
      path: standardizedPath,
      url: publicUrlData.publicUrl
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown upload error'
    };
  }
}

/**
 * Uploads a file with automatic directory creation
 * Note: Supabase storage automatically creates directories when files are uploaded
 * @param file - The file to upload
 * @param filename - The desired filename
 * @param bucket - The storage bucket name
 * @returns Promise<UploadResult>
 */
export async function uploadWithAutoCreateDirectories(
  file: UploadableFile,
  filename: string,
  bucket: string = PRODUCT_BUCKET
): Promise<UploadResult> {
  return uploadProductImage(file, filename, bucket);
}

/**
 * Deletes a file from Supabase storage
 * @param path - The file path to delete
 * @param bucket - The storage bucket name
 * @returns Promise<UploadResult>
 */
export async function deleteProductImage(
  path: string,
  bucket: string = PRODUCT_BUCKET
): Promise<UploadResult> {
  // Validate the path before deletion
  const validationResult = safeValidatePath(path);
  
  if (!validationResult.success && !path.startsWith('products/public/')) {
    return {
      success: false,
      error: 'Invalid path for deletion'
    };
  }

  if (!supabase) {
    return {
      success: false,
      error: 'Supabase client not initialized'
    };
  }

  try {
    const { error } = await supabase.storage
      .from(bucket)
      .remove([path]);

    if (error) {
      return {
        success: false,
        error: `Delete failed: ${error.message}`
      };
    }

    return {
      success: true,
      path
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown delete error'
    };
  }
}

/**
 * Lists all files in a directory
 * @param directory - The directory path (e.g., 'products/public/')
 * @param bucket - The storage bucket name
 * @returns Promise<UploadResult>
 */
export async function listProductImages(
  directory: string = 'products/public/',
  bucket: string = PRODUCT_BUCKET
): Promise<UploadResult & { files?: { name: string; path: string }[] }> {
  if (!supabase) {
    return {
      success: false,
      error: 'Supabase client not initialized'
    };
  }

  try {
    const { data, error } = await supabase.storage
      .from(bucket)
      .list(directory, {
        limit: 100,
        offset: 0,
        sortBy: { column: 'name', order: 'asc' }
      });

    if (error) {
      return {
        success: false,
        error: `List failed: ${error.message}`
      };
    }

    const files = data?.map(item => ({
      name: item.name,
      path: `${directory}${item.name}`
    })) || [];

    return {
      success: true,
      files
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown list error'
    };
  }
}

/**
 * Validates and returns a standardized path for client-side use
 * @param filename - The filename to validate
 * @returns ValidationResult with the standardized path
 */
export function prepareUploadPath(filename: string): ValidationResult {
  return safeValidatePath(filename);
}
