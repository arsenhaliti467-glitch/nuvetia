/**
 * Storage Image Management Script
 * 
 * This script provides utilities to manage images in the Supabase 'products' storage bucket.
 * 
 * Usage:
 *   npx tsx scripts/manage-storage-images.ts <command> [options]
 * 
 * Commands:
 *   list      - List all files in the products bucket
 *   delete    - Delete all files from the products bucket
 *   upload    - Upload sample test images to the products bucket
 *   help      - Show this help message
 * 
 * Examples:
 *   npx tsx scripts/manage-storage-images.ts list
 *   npx tsx scripts/manage-storage-images.ts delete
 *   npx tsx scripts/manage-storage-images.ts upload
 */

import { createClient, SupabaseClient, StorageFile } from '@supabase/supabase-js';
import * as fs from 'fs';
import * as path from 'path';

// Configuration - Using values from .env.local
const SUPABASE_URL = 'https://ofzvaqjdmvoywbbnlqom.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im9menZhcWpkbXZveXdiYm5scW9tIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzA0MzM1NjQsImV4cCI6MjA4NjAwOTU2NH0.wcqSw9p3Iwkj2Rsl_DUOahq2KkcWeY3_6RXMtssCEJY';

// Optional: Service role key for admin operations (set in environment if needed)
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

// Storage bucket configuration
const STORAGE_BUCKET = 'products';
const STORAGE_PATH = 'products/public';

// Create Supabase client - uses service role if available for admin operations
const createClientWithAuth = (useServiceRole: boolean = false): SupabaseClient => {
  const key = useServiceRole && SUPABASE_SERVICE_ROLE_KEY 
    ? SUPABASE_SERVICE_ROLE_KEY 
    : SUPABASE_ANON_KEY;
  
  return createClient(SUPABASE_URL, key, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
};

/**
 * List all files in the products storage bucket
 */
async function listFiles(client: SupabaseClient): Promise<StorageFile[]> {
  console.log(`\n📂 Listing all files in '${STORAGE_BUCKET}/${STORAGE_PATH}'...`);
  
  const { data, error } = await client
    .storage
    .from(STORAGE_BUCKET)
    .list(STORAGE_PATH.replace('products/', ''), {
      limit: 100,
      offset: 0,
      sortBy: { column: 'name', order: 'asc' },
    });

  if (error) {
    console.error('❌ Error listing files:', error.message);
    throw error;
  }

  if (!data || data.length === 0) {
    console.log('📭 No files found in the bucket.');
    return [];
  }

  console.log(`✅ Found ${data.length} file(s):\n`);
  data.forEach((file, index) => {
    const sizeKB = (file.metadata?.size || 0) / 1024;
    const sizeStr = sizeKB < 1 ? `${Math.round((file.metadata?.size || 0) / 1024 * 1000)} B` : `${sizeKB.toFixed(2)} KB`;
    console.log(`  ${index + 1}. ${file.name} (${sizeStr})`);
    console.log(`     - ID: ${file.id}`);
    console.log(`     - Created: ${file.created_at}`);
  });

  return data;
}

/**
 * Delete all files from the products storage bucket
 */
async function deleteAllFiles(client: SupabaseClient): Promise<number> {
  console.log(`\n🗑️  Deleting all files from '${STORAGE_BUCKET}/${STORAGE_PATH}'...`);
  
  // First, get all files
  const files = await listFiles(client);
  
  if (files.length === 0) {
    console.log('📭 No files to delete.');
    return 0;
  }

  // Extract file paths for deletion
  const filePaths = files.map(file => `${STORAGE_PATH.replace('products/', '')}/${file.name}`);
  
  console.log(`\n🗑️  Deleting ${filePaths.length} file(s)...`);

  const { data, error } = await client
    .storage
    .from(STORAGE_BUCKET)
    .remove(filePaths);

  if (error) {
    console.error('❌ Error deleting files:', error.message);
    throw error;
  }

  console.log(`✅ Successfully deleted ${files.length} file(s)!`);
  return files.length;
}

/**
 * Upload sample test images to the products bucket
 */
async function uploadSampleImages(client: SupabaseClient): Promise<number> {
  console.log(`\n📤 Uploading sample test images to '${STORAGE_BUCKET}/${STORAGE_PATH}'...`);

  // Create sample images (1x1 pixel PNG in different colors)
  const sampleImages = [
    { name: 'test-red.png', color: '#FF0000', description: 'Red test image' },
    { name: 'test-green.png', color: '#00FF00', description: 'Green test image' },
    { name: 'test-blue.png', color: '#0000FF', description: 'Blue test image' },
    { name: 'test-yellow.png', color: '#FFFF00', description: 'Yellow test image' },
    { name: 'test-purple.png', color: '#800080', description: 'Purple test image' },
  ];

  let uploadedCount = 0;

  for (const image of sampleImages) {
    try {
      // Create a simple 1x1 PNG with the specified color
      // PNG header + IHDR + IDAT (uncompressed) + IEND for a 1x1 image
      const r = parseInt(image.color.slice(1, 3), 16);
      const g = parseInt(image.color.slice(3, 5), 16);
      const b = parseInt(image.color.slice(5, 7), 16);
      
      // Create raw RGBA data for 1x1 pixel
      const rawData = Buffer.from([r, g, b, 255]);
      
      // Simple BMP-like format for compatibility (easier than PNG encoding)
      // Creating a simple PPM format image (P6 binary PPM)
      const ppmHeader = `P6\n1 1\n255\n`;
      const ppmData = Buffer.concat([
        Buffer.from(ppmHeader),
        Buffer.from([r, g, b])
      ]);

      const filePath = `${STORAGE_PATH.replace('products/', '')}/${image.name}`;

      console.log(`  Uploading ${image.name}...`);

      const { data, error } = await client
        .storage
        .from(STORAGE_BUCKET)
        .upload(filePath, ppmData, {
          contentType: 'image/x-portable-pixmap',
          upsert: true,
        });

      if (error) {
        console.error(`  ❌ Error uploading ${image.name}:`, error.message);
        continue;
      }

      console.log(`  ✅ ${image.name} uploaded successfully!`);
      uploadedCount++;
    } catch (err) {
      console.error(`  ❌ Failed to upload ${image.name}:`, err);
    }
  }

  console.log(`\n✅ Successfully uploaded ${uploadedCount}/${sampleImages.length} image(s)!`);
  return uploadedCount;
}

/**
 * Main function to handle command-line arguments
 */
async function main() {
  const args = process.argv.slice(2);
  const command = args[0]?.toLowerCase() || 'help';

  console.log('🖼️  Supabase Storage Image Manager');
  console.log('===================================');
  console.log(`📦 Bucket: ${STORAGE_BUCKET}`);
  console.log(`📁 Path: ${STORAGE_PATH}`);

  // Determine if we should use service role for admin operations
  const useServiceRole = args.includes('--service-role') || args.includes('-s');
  if (useServiceRole) {
    if (!SUPABASE_SERVICE_ROLE_KEY) {
      console.warn('⚠️  Service role key not found in SUPABASE_SERVICE_ROLE_KEY environment variable.');
      console.warn('   Falling back to anon key (may fail if RLS policies prevent operations).');
    } else {
      console.log('🔑 Using service role key for admin operations.');
    }
  }

  const client = createClientWithAuth(useServiceRole && !!SUPABASE_SERVICE_ROLE_KEY);

  try {
    switch (command) {
      case 'list':
        await listFiles(client);
        break;

      case 'delete':
        const deletedCount = await deleteAllFiles(client);
        console.log(`\n🗑️  Total files deleted: ${deletedCount}`);
        break;

      case 'upload':
        const uploadedCount = await uploadSampleImages(client);
        console.log(`\n📤 Total files uploaded: ${uploadedCount}`);
        break;

      case 'help':
      default:
        showHelp();
        break;
    }
  } catch (error) {
    console.error('\n❌ Operation failed:', error);
    process.exit(1);
  }

  console.log('\n✨ Done!');
}

/**
 * Show help message
 */
function showHelp() {
  console.log(`
📖 Usage:
  npx tsx scripts/manage-storage-images.ts <command> [options]

🔧 Commands:
  list      List all files in the products bucket
  delete    Delete all files from the products bucket
  upload    Upload sample test images to the products bucket
  help      Show this help message

🔨 Options:
  -s, --service-role    Use service role key for admin operations
                       (requires SUPABASE_SERVICE_ROLE_KEY env var)

📝 Examples:
  npx tsx scripts/manage-storage-images.ts list
  npx tsx scripts/manage-storage-images.ts list --service-role
  npx tsx scripts/manage-storage-images.ts delete
  npx tsx scripts/manage-storage-images.ts upload
  `);
}

// Run the main function
main();
