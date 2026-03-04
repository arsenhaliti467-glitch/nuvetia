/**
 * Image Import/Re-upload Workflow Test Suite
 * 
 * This test file verifies the functionality of:
 * - importImageFromUrl(): Import a single image from an external URL
 * - bulkImportImages(): Import multiple images from URLs
 * - reuploadExistingImage(): Replace an existing image with a new one
 * 
 * Prerequisites:
 * 1. Supabase client must be configured with valid credentials
 * 2. User must be authenticated (authenticate first via Supabase Auth)
 * 3. A product must exist in the database (or use the placeholder below)
 * 4. The 'products' storage bucket must be configured
 * 
 * Usage:
 * npx ts-node test-image-import.ts
 * 
 * Or run with tsx:
 * npx tsx test-image-import.ts
 */

import { supabase, auth } from './lib/supabase';
import {
  importImageFromUrl,
  bulkImportImages,
  reuploadExistingImage,
  validateImageUrl,
  quickImportFromUrl,
  type ImportImageOptions
} from './lib/image-import';
import type { ProductImage, Product } from './types/supabase';

// ============================================
// CONFIGURATION
// ============================================

// ⚠️ REPLACE THIS with an actual product ID from your database
// Run: SELECT id FROM products LIMIT 1;
const TEST_PRODUCT_ID = '00000000-0000-0000-0000-000000000000'; // Placeholder - UPDATE THIS!

// Test image URLs (publicly accessible images for testing)
const TEST_IMAGE_URLS = {
  valid: [
    'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=500&q=80', // headphones
    'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=500&q=80', // watch
    'https://images.unsplash.com/photo-1526170375885-4d8ecf77b99f?w=500&q=80', // camera
  ],
  invalid: [
    'not-a-valid-url',
    'https://example.com/not-an-image.html',
    'ftp://example.com/image.jpg',
  ],
  nonImage: [
    'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf',
  ],
};

// ============================================
// HELPER FUNCTIONS
// ============================================

/**
 * Sleep utility for delaying operations
 */
function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Format bytes to human readable string
 */
function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

/**
 * Get authenticated user or fail if not authenticated
 */
async function getAuthenticatedUser(): Promise<{ id: string; email: string } | null> {
  const { data: { user }, error } = await supabase.auth.getUser();
  
  if (error) {
    console.error('Auth error:', error.message);
    return null;
  }
  
  if (!user) {
    console.log('⚠️  No authenticated user. Please sign in first.');
    return null;
  }
  
  return { id: user.id, email: user.email || 'unknown' };
}

/**
 * Check if a product exists in the database
 */
async function getExistingProduct(): Promise<Product | null> {
  const { data, error } = await supabase
    .from('products')
    .select('*')
    .limit(1)
    .single();
  
  if (error) {
    console.warn('Could not fetch existing product:', error.message);
    return null;
  }
  
  return data;
}

/**
 * Delete test images from database (cleanup)
 */
async function cleanupTestImages(imageIds: string[]): Promise<void> {
  if (imageIds.length === 0) return;
  
  console.log(`🧹 Cleaning up ${imageIds.length} test image(s)...`);
  
  const { error } = await supabase
    .from('product_images')
    .delete()
    .in('id', imageIds);
  
  if (error) {
    console.warn('Cleanup warning:', error.message);
  }
}

// ============================================
// TEST SUITE
// ============================================

/**
 * Run all image import tests
 */
async function runTests(): Promise<void> {
  console.log('\n' + '='.repeat(60));
  console.log('🖼️  IMAGE IMPORT/RE-UPLOAD WORKFLOW TESTS');
  console.log('='.repeat(60));
  
  // Check authentication
  const user = await getAuthenticatedUser();
  if (!user) {
    console.log('\n❌ TEST FAILED: Authentication required');
    console.log('   Please sign in before running these tests.');
    console.log('   Run: npx supabase auth signInWithPassword ...');
    return;
  }
  
  console.log(`✅ Authenticated as: ${user.email} (${user.id})`);
  
  // Get or validate product ID
  let productId = TEST_PRODUCT_ID;
  const existingProduct = await getExistingProduct();
  
  if (existingProduct) {
    productId = existingProduct.id;
    console.log(`✅ Using existing product: ${productId} (${existingProduct.name})`);
  } else if (productId === '00000000-0000-0000-0000-000000000000') {
    console.log('\n⚠️  WARNING: No products found and TEST_PRODUCT_ID is placeholder');
    console.log('   Please update TEST_PRODUCT_ID with a valid product UUID');
    console.log('   Skipping database-related tests...\n');
  }
  
  const testResults: {
    name: string;
    passed: boolean;
    error?: string;
    details?: string;
  }[] = [];
  
  const createdImageIds: string[] = [];
  
  // ========================================
  // TEST 1: URL Validation
  // ========================================
  console.log('\n' + '-'.repeat(40));
  console.log('TEST 1: URL Validation');
  console.log('-'.repeat(40));
  
  // Valid URL
  const validUrlResult = await validateImageUrl(TEST_IMAGE_URLS.valid[0]);
  testResults.push({
    name: 'Validate valid image URL',
    passed: validUrlResult.valid && validUrlResult.accessible,
    error: validUrlResult.error,
    details: `Content-Type: ${validUrlResult.contentType || 'N/A'}`
  });
  console.log(`  ${validUrlResult.valid ? '✅' : '❌'} Valid URL: ${validUrlResult.valid} (Accessible: ${validUrlResult.accessible})`);
  
  // Invalid URL
  const invalidUrlResult = await validateImageUrl(TEST_IMAGE_URLS.invalid[0]);
  testResults.push({
    name: 'Reject invalid URL',
    passed: !invalidUrlResult.valid,
    error: invalidUrlResult.error,
  });
  console.log(`  ${!invalidUrlResult.valid ? '✅' : '❌'} Invalid URL rejected: ${!invalidUrlResult.valid}`);
  
  // Non-image URL
  if (TEST_IMAGE_URLS.nonImage.length > 0) {
    const nonImageResult = await validateImageUrl(TEST_IMAGE_URLS.nonImage[0]);
    testResults.push({
      name: 'Reject non-image URL',
      passed: !nonImageResult.valid,
      error: nonImageResult.error,
      details: `Content-Type: ${nonImageResult.contentType || 'N/A'}`
    });
    console.log(`  ${!nonImageResult.valid ? '✅' : '❌'} Non-image URL rejected: ${!nonImageResult.valid}`);
  }
  
  // ========================================
  // TEST 2: Single Image Import
  // ========================================
  console.log('\n' + '-'.repeat(40));
  console.log('TEST 2: Single Image Import from URL');
  console.log('-'.repeat(40));
  
  if (existingProduct) {
    try {
      console.log(`  📥 Importing image from: ${TEST_IMAGE_URLS.valid[0]}`);
      
      const importedImage = await importImageFromUrl(
        TEST_IMAGE_URLS.valid[0],
        productId,
        {
          altText: 'Test imported image',
          isPrimary: true,
        }
      );
      
      testResults.push({
        name: 'Import single image from URL',
        passed: !!importedImage.id && !!importedImage.image_url,
        details: `Image ID: ${importedImage.id}, URL: ${importedImage.image_url?.substring(0, 50)}...`
      });
      
      console.log(`  ✅ Image imported successfully!`);
      console.log(`     ID: ${importedImage.id}`);
      console.log(`     URL: ${importedImage.image_url}`);
      console.log(`     Size: ${formatBytes(importedImage.file_size || 0)}`);
      console.log(`     Type: ${importedImage.file_type}`);
      console.log(`     Is Primary: ${importedImage.is_primary}`);
      
      // Store for cleanup
      createdImageIds.push(importedImage.id);
      
      // Test re-upload with this image
      console.log('\n  📤 Testing re-upload with new image...');
      
      const reuploadedImage = await reuploadExistingImage(
        importedImage.id,
        TEST_IMAGE_URLS.valid[1],
        {
          altText: 'Replaced image',
          isPrimary: true,
        }
      );
      
      testResults.push({
        name: 'Re-upload existing image with new URL',
        passed: !!reuploadedImage.id && reuploadedImage.id === importedImage.id,
        details: `New URL: ${reuploadedImage.image_url?.substring(0, 50)}...`
      });
      
      console.log(`  ✅ Image re-uploaded successfully!`);
      console.log(`     ID: ${reuploadedImage.id} (same as original)`);
      console.log(`     New URL: ${reuploadedImage.image_url?.substring(0, 50)}...`);
      
    } catch (error: any) {
      testResults.push({
        name: 'Import single image from URL',
        passed: false,
        error: error.message,
      });
      console.log(`  ❌ Import failed: ${error.message}`);
    }
  } else {
    console.log('  ⚠️  Skipped (no product available)');
    testResults.push({
      name: 'Import single image from URL',
      passed: false,
      error: 'No product available',
    });
  }
  
  // ========================================
  // TEST 3: Bulk Import
  // ========================================
  console.log('\n' + '-'.repeat(40));
  console.log('TEST 3: Bulk Import Multiple Images');
  console.log('-'.repeat(40));
  
  if (existingProduct && TEST_IMAGE_URLS.valid.length > 1) {
    try {
      console.log(`  📥 Importing ${TEST_IMAGE_URLS.valid.length} images...`);
      
      const bulkResult = await bulkImportImages(TEST_IMAGE_URLS.valid, productId);
      
      testResults.push({
        name: 'Bulk import images',
        passed: bulkResult.successful > 0 && bulkResult.successful <= bulkResult.total,
        details: `Successful: ${bulkResult.successful}/${bulkResult.total}, Failed: ${bulkResult.failed}`
      });
      
      console.log(`  ✅ Bulk import completed!`);
      console.log(`     Total: ${bulkResult.total}`);
      console.log(`     Successful: ${bulkResult.successful}`);
      console.log(`     Failed: ${bulkResult.failed}`);
      
      if (bulkResult.errors.length > 0) {
        console.log(`     Errors:`);
        bulkResult.errors.forEach(err => {
          console.log(`       - ${err.url}: ${err.error}`);
        });
      }
      
      // Store created images for cleanup
      bulkResult.images.forEach(img => createdImageIds.push(img.id));
      
      // ========================================
      // TEST 4: Quick Import
      // ========================================
      console.log('\n' + '-'.repeat(40));
      console.log('TEST 4: Quick Import (simplified interface)');
      console.log('-'.repeat(40));
      
      const quickResult = await quickImportFromUrl(TEST_IMAGE_URLS.valid[0], productId);
      
      testResults.push({
        name: 'Quick import single image',
        passed: quickResult.success,
        error: quickResult.error,
      });
      
      console.log(`  ${quickResult.success ? '✅' : '❌'} Quick import: ${quickResult.success ? 'Success' : 'Failed'}`);
      if (quickResult.error) {
        console.log(`     Error: ${quickResult.error}`);
      } else if (quickResult.image) {
        console.log(`     Image ID: ${quickResult.image.id}`);
        createdImageIds.push(quickResult.image.id);
      }
      
    } catch (error: any) {
      testResults.push({
        name: 'Bulk import images',
        passed: false,
        error: error.message,
      });
      console.log(`  ❌ Bulk import failed: ${error.message}`);
    }
  } else {
    console.log('  ⚠️  Skipped (insufficient test URLs or no product)');
    testResults.push({
      name: 'Bulk import images',
      passed: false,
      error: 'Insufficient test data',
    });
  }
  
  // ========================================
  // TEST 5: Validation Tests
  // ========================================
  console.log('\n' + '-'.repeat(40));
  console.log('TEST 5: Error Handling & Validation');
  console.log('-'.repeat(40));
  
  // Empty URL
  try {
    await importImageFromUrl('', productId);
    testResults.push({ name: 'Reject empty URL', passed: false });
  } catch (error: any) {
    testResults.push({
      name: 'Reject empty URL',
      passed: error.message.includes('zbrazët') || error.message.includes('empty'),
    });
    console.log(`  ✅ Empty URL rejected: ${error.message.substring(0, 50)}...`);
  }
  
  // Invalid URL format
  try {
    await importImageFromUrl('not-a-valid-url', productId);
    testResults.push({ name: 'Reject malformed URL', passed: false });
  } catch (error: any) {
    testResults.push({
      name: 'Reject malformed URL',
      passed: error.message.includes('pavlefshme') || error.message.includes('invalid'),
    });
    console.log(`  ✅ Invalid URL rejected: ${error.message.substring(0, 50)}...`);
  }
  
  // ========================================
  // TEST 6: File-based Re-upload (if product exists)
  // ========================================
  console.log('\n' + '-'.repeat(40));
  console.log('TEST 6: Re-upload with File Object');
  console.log('-'.repeat(40));
  
  if (existingProduct && createdImageIds.length > 0) {
    try {
      // Create a simple test file (1x1 pixel PNG)
      const base64Png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
      const binaryData = Buffer.from(base64Png, 'base64');
      
      const testFile = new File([binaryData], 'test-image.png', { type: 'image/png' });
      
      console.log(`  📤 Re-uploading image with File object...`);
      
      const fileReuploadResult = await reuploadExistingImage(
        createdImageIds[0],
        testFile,
        { altText: 'Uploaded via file' }
      );
      
      testResults.push({
        name: 'Re-upload image with File object',
        passed: !!fileReuploadResult.id,
        details: `File type: ${fileReuploadResult.file_type}, Size: ${formatBytes(fileReuploadResult.file_size || 0)}`
      });
      
      console.log(`  ✅ File re-upload successful!`);
      console.log(`     ID: ${fileReuploadResult.id}`);
      console.log(`     Type: ${fileReuploadResult.file_type}`);
      console.log(`     Size: ${formatBytes(fileReuploadResult.file_size || 0)}`);
      
    } catch (error: any) {
      testResults.push({
        name: 'Re-upload image with File object',
        passed: false,
        error: error.message,
      });
      console.log(`  ❌ File re-upload failed: ${error.message}`);
    }
  } else {
    console.log('  ⚠️  Skipped (no images available for re-upload test)');
    testResults.push({
      name: 'Re-upload image with File object',
      passed: false,
      error: 'No images available',
    });
  }
  
  // ========================================
  // CLEANUP
  // ========================================
  console.log('\n' + '-'.repeat(40));
  console.log('CLEANUP');
  console.log('-'.repeat(40));
  
  await cleanupTestImages(createdImageIds);
  console.log(`  ✅ Cleaned up ${createdImageIds.length} test image(s)`);
  
  // ========================================
  // SUMMARY
  // ========================================
  console.log('\n' + '='.repeat(60));
  console.log('📊 TEST SUMMARY');
  console.log('='.repeat(60));
  
  const passed = testResults.filter(r => r.passed).length;
  const failed = testResults.filter(r => !r.passed).length;
  
  console.log(`\n  Total: ${testResults.length}`);
  console.log(`  ✅ Passed: ${passed}`);
  console.log(`  ❌ Failed: ${failed}`);
  
  if (failed > 0) {
    console.log('\n  Failed tests:');
    testResults
      .filter(r => !r.passed)
      .forEach(r => {
        console.log(`    - ${r.name}`);
        if (r.error) console.log(`      Error: ${r.error}`);
      });
  }
  
  console.log('\n' + '='.repeat(60));
  
  // Exit with appropriate code for CI/CD
  process.exit(failed > 0 ? 1 : 0);
}

// ============================================
// SCRIPT ENTRY POINT
// ============================================

// Check if running in Node.js environment
const isNode = typeof window === 'undefined';

// Only run in Node.js or when explicitly requested
if (isNode) {
  runTests()
    .then(() => {
      console.log('\n✨ All tests completed!');
      process.exit(0);
    })
    .catch((error) => {
      console.error('\n💥 Test execution failed:', error);
      process.exit(1);
    });
} else {
  console.log('\n⚠️  This test file is designed to run in Node.js environment.');
  console.log('   Use: npx ts-node test-image-import.ts');
  console.log('   Or: npx tsx test-image-import.ts');
  
  // Export functions for browser console testing
  if (typeof window !== 'undefined') {
    (window as any).imageImportTests = {
      importImageFromUrl,
      bulkImportImages,
      reuploadExistingImage,
      validateImageUrl,
      quickImportFromUrl,
      runTests,
    };
  }
}

export {
  runTests,
  importImageFromUrl,
  bulkImportImages,
  reuploadExistingImage,
  validateImageUrl,
  quickImportFromUrl,
};
