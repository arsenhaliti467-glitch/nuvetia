/**
 * Storage Validation Test Script
 * Tests Supabase storage bucket configuration for image upload functionality
 */

import { createClient } from '@supabase/supabase-js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

// Directory setup for ESM
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load environment variables from .env.local
const envPath = path.join(__dirname, '.env.local');
const envContent = fs.readFileSync(envPath, 'utf-8');
const envVars: Record<string, string> = {};

envContent.split('\n').forEach(line => {
  const [key, ...valueParts] = line.split('=');
  if (key && valueParts.length > 0) {
    envVars[key.trim()] = valueParts.join('=').trim();
  }
});

const supabaseUrl = envVars['VITE_SUPABASE_URL'];
const supabaseAnonKey = envVars['VITE_SUPABASE_ANON_KEY'];

// Test results tracking
const testResults: {
  test: string;
  status: 'PASS' | 'FAIL' | 'WARN' | 'INFO';
  message: string;
  details?: unknown;
  error?: string;
}[] = [];

// Create Supabase client
const supabase = createClient(supabaseUrl, supabaseAnonKey);

/**
 * Helper function to log test results
 */
function logResult(test: string, status: 'PASS' | 'FAIL' | 'WARN' | 'INFO', message: string, details?: unknown, error?: string) {
  const result = { test, status, message, details, error };
  testResults.push(result);
  console.log(`[${status}] ${test}: ${message}`);
  if (error) console.log(`  Error: ${error}`);
  if (details) console.log(`  Details: ${JSON.stringify(details, null, 2)}`);
}

/**
 * Create a minimal 1x1 pixel PNG test image
 */
function createTestImage(): Buffer {
  // Minimal 1x1 PNG image (8 bytes)
  const pngBytes = Buffer.from([
    0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, // PNG signature
    0x00, 0x00, 0x00, 0x0D, 0x49, 0x48, 0x44, 0x52, // IHDR chunk
    0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, // 1x1 dimensions
    0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53,
    0xDE, 0x00, 0x00, 0x00, 0x0C, 0x49, 0x44, 0x41,
    0x54, 0x08, 0xD7, 0x63, 0x68, 0xCC, 0xCC, 0x6E,
    0x00, 0x00, 0x00, 0x03, 0x00, 0x01, 0x00, 0x05,
    0xFE, 0xD4, 0x5B, 0x38, 0x00, 0x00, 0x00, 0x00,
    0x49, 0x45, 0x4E, 0x44, 0xAE, 0x42, 0x60, 0x82
  ]);
  return pngBytes;
}

/**
 * Test 1: Verify Supabase Connection
 */
async function testSupabaseConnection() {
  console.log('\n=== Test 1: Supabase Connection ===');
  try {
    const { data, error } = await supabase.from('products').select('count').limit(1);
    
    if (error) {
      // If table doesn't exist, connection still works but table is missing
      if (error.message.includes('relation "products" does not exist')) {
        logResult('Supabase Connection', 'WARN', 'Connection successful, but products table not found', null, error.message);
      } else {
        logResult('Supabase Connection', 'FAIL', 'Connection error', null, error.message);
      }
    } else {
      logResult('Supabase Connection', 'PASS', 'Successfully connected to Supabase');
    }
    
    // Test auth connection as well
    const { data: authData, error: authError } = await supabase.auth.getSession();
    if (authError) {
      logResult('Supabase Auth', 'WARN', 'Auth connection issue', null, authError.message);
    } else {
      logResult('Supabase Auth', 'PASS', 'Auth service accessible');
    }
  } catch (err: unknown) {
    const errorMessage = err instanceof Error ? err.message : String(err);
    logResult('Supabase Connection', 'FAIL', 'Failed to connect', null, errorMessage);
  }
}

/**
 * Test 2: Check if 'products' bucket exists and get configuration
 */
async function testBucketExists() {
  console.log('\n=== Test 2: Products Bucket Existence ===');
  try {
    const bucketName = 'products';
    const { data: buckets, error } = await supabase.storage.listBuckets();
    
    if (error) {
      logResult('List Buckets', 'FAIL', 'Failed to list buckets', null, error.message);
      return;
    }
    
    const productsBucket = buckets?.find(b => b.name === bucketName);
    
    if (!productsBucket) {
      logResult('Products Bucket', 'FAIL', `Bucket '${bucketName}' does not exist`, { availableBuckets: buckets?.map(b => b.name) });
      return;
    }
    
    logResult('Products Bucket', 'PASS', `Bucket '${bucketName}' exists`, {
      id: productsBucket.id,
      name: productsBucket.name,
      public: productsBucket.public,
      created_at: productsBucket.created_at,
      updated_at: productsBucket.updated_at,
    });
    
    // Check if bucket is public
    if (productsBucket.public) {
      logResult('Bucket Public Access', 'PASS', 'Bucket is configured as public');
    } else {
      logResult('Bucket Public Access', 'FAIL', 'Bucket is NOT public - uploads may fail');
    }
    
  } catch (err: unknown) {
    const errorMessage = err instanceof Error ? err.message : String(err);
    logResult('Products Bucket', 'FAIL', 'Error checking bucket', null, errorMessage);
  }
}

/**
 * Test 3: Get bucket configuration (MIME types, size limits)
 */
async function testBucketConfiguration() {
  console.log('\n=== Test 3: Bucket Configuration ===');
  try {
    // Get bucket info with detailed configuration
    const { data: buckets, error } = await supabase.storage.getBucket('products');
    
    if (error) {
      logResult('Bucket Configuration', 'FAIL', 'Failed to get bucket configuration', null, error.message);
      return;
    }
    
    const bucket = buckets;
    logResult('Bucket Configuration', 'INFO', 'Bucket configuration retrieved', {
      id: bucket.id,
      name: bucket.name,
      public: bucket.public,
      file_size_limit: bucket.file_size_limit,
      allowed_mime_types: bucket.allowed_mime_types,
    });
    
    // Check file size limit
    if (bucket.file_size_limit) {
      const sizeInMB = bucket.file_size_limit / (1024 * 1024);
      logResult('File Size Limit', 'INFO', `Limit: ${sizeInMB.toFixed(2)} MB`);
    } else {
      logResult('File Size Limit', 'WARN', 'No file size limit configured (may use default)');
    }
    
    // Check allowed MIME types
    if (bucket.allowed_mime_types && bucket.allowed_mime_types.length > 0) {
      logResult('Allowed MIME Types', 'INFO', `Allowed types: ${bucket.allowed_mime_types.join(', ')}`);
      
      // Verify common image types are allowed
      const requiredTypes = ['image/png', 'image/jpeg', 'image/webp'];
      const missingTypes = requiredTypes.filter(t => !bucket.allowed_mime_types?.includes(t));
      
      if (missingTypes.length > 0) {
        logResult('MIME Type Coverage', 'WARN', `Missing types: ${missingTypes.join(', ')}`);
      } else {
        logResult('MIME Type Coverage', 'PASS', 'All common image types are allowed');
      }
    } else {
      logResult('Allowed MIME Types', 'WARN', 'No MIME type restrictions configured');
    }
    
  } catch (err: unknown) {
    const errorMessage = err instanceof Error ? err.message : String(err);
    logResult('Bucket Configuration', 'FAIL', 'Error getting configuration', null, errorMessage);
  }
}

/**
 * Test 4: Test upload permissions
 */
async function testUploadPermissions() {
  console.log('\n=== Test 4: Upload Permissions ===');
  try {
    const testImage = createTestImage();
    const testFileName = `test-validation-${Date.now()}.png`;
    
    // Attempt to upload test image
    const { data: uploadData, error: uploadError } = await supabase.storage
      .from('products')
      .upload(testFileName, testImage, {
        contentType: 'image/png',
        upsert: false,
      });
    
    if (uploadError) {
      logResult('Upload Permission', 'FAIL', 'Upload denied', null, uploadError.message);
      
      // Check for specific error types
      if (uploadError.message.includes('not authorized') || uploadError.message.includes('permission')) {
        logResult('Permission Type', 'INFO', 'RLS or IAM policy is blocking uploads');
      } else if (uploadError.message.includes('bucket')) {
        logResult('Permission Type', 'INFO', 'Bucket may not exist or is misconfigured');
      }
      
      return;
    }
    
    logResult('Upload Permission', 'PASS', 'Successfully uploaded test file', {
      path: uploadData.path,
    });
    
    // Test 4a: Clean up test file
    const { error: deleteError } = await supabase.storage
      .from('products')
      .remove([testFileName]);
    
    if (deleteError) {
      logResult('Cleanup Test File', 'WARN', 'Could not delete test file', null, deleteError.message);
    } else {
      logResult('Cleanup Test File', 'PASS', 'Test file cleaned up successfully');
    }
    
  } catch (err: unknown) {
    const errorMessage = err instanceof Error ? err.message : String(err);
    logResult('Upload Permission', 'FAIL', 'Upload test failed', null, errorMessage);
  }
}

/**
 * Test 5: Verify RLS policies on storage.objects
 */
async function testRLSPolicies() {
  console.log('\n=== Test 5: RLS Policies ===');
  try {
    // Try to list objects in the bucket (tests read permissions)
    const { data: objects, error: listError } = await supabase.storage
      .from('products')
      .list('', {
        limit: 10,
        offset: 0,
      });
    
    if (listError) {
      if (listError.message.includes('RLS') || listError.message.includes('policy')) {
        logResult('List Objects (RLS)', 'FAIL', 'RLS policy blocking list operation', null, listError.message);
      } else {
        logResult('List Objects (RLS)', 'FAIL', 'Cannot list objects', null, listError.message);
      }
    } else {
      logResult('List Objects (RLS)', 'PASS', 'Can list objects in bucket', {
        count: objects?.length || 0,
      });
    }
    
    // Get bucket public URL (tests public access)
    const { data: publicUrlData } = supabase.storage
      .from('products')
      .getPublicUrl('test-nonexistent.png');
    
    if (publicUrlData) {
      logResult('Public URL Generation', 'PASS', 'Public URL can be generated', {
        url: publicUrlData.publicUrl,
      });
    }
    
  } catch (err: unknown) {
    const errorMessage = err instanceof Error ? err.message : String(err);
    logResult('RLS Policies', 'FAIL', 'Error testing RLS policies', null, errorMessage);
  }
}

/**
 * Test 6: Check CORS configuration
 */
async function testCORSConfiguration() {
  console.log('\n=== Test 6: CORS Configuration ===');
  try {
    // CORS configuration is typically set at the bucket level
    // We can check if the bucket accepts requests from different origins
    
    // Create a simple test to verify the endpoint accepts requests
    const testOrigin = 'http://localhost:5173'; // Common Vite dev server
    
    // This is a simplified test - real CORS testing would require browser context
    const { data: buckets, error } = await supabase.storage.listBuckets();
    
    if (error) {
      logResult('CORS Configuration', 'FAIL', 'Cannot verify CORS settings', null, error.message);
      return;
    }
    
    const productsBucket = buckets?.find(b => b.name === 'products');
    
    if (productsBucket) {
      // Supabase Storage uses the same endpoint for all origins
      // CORS is typically pre-configured to allow common origins
      logResult('CORS Configuration', 'INFO', 'Storage bucket accessible - CORS is pre-configured by Supabase', {
        bucket: productsBucket.name,
        note: 'Supabase Storage automatically handles CORS for web applications',
        recommendation: 'Test actual uploads from browser to verify CORS works',
      });
    }
    
  } catch (err: unknown) {
    const errorMessage = err instanceof Error ? err.message : String(err);
    logResult('CORS Configuration', 'FAIL', 'Error checking CORS', null, errorMessage);
  }
}

/**
 * Test 7: Network connectivity test
 */
async function testNetworkConnectivity() {
  console.log('\n=== Test 7: Network Connectivity ===');
  try {
    // Test basic connectivity by making a simple request
    const startTime = Date.now();
    
    const { data, error } = await supabase.storage.listBuckets();
    
    const endTime = Date.now();
    const latency = endTime - startTime;
    
    if (error) {
      logResult('Network Connectivity', 'FAIL', 'Cannot reach Supabase Storage', null, error.message);
    } else {
      logResult('Network Connectivity', 'PASS', `Connected to Supabase Storage (${latency}ms latency)`, {
        bucketsCount: data?.length || 0,
      });
    }
    
  } catch (err: unknown) {
    const errorMessage = err instanceof Error ? err.message : String(err);
    logResult('Network Connectivity', 'FAIL', 'Network error', null, errorMessage);
  }
}

/**
 * Main test runner
 */
async function runAllTests() {
  console.log('╔════════════════════════════════════════════════════════════════╗');
  console.log('║         SUPABASE STORAGE VALIDATION TEST SCRIPT                ║');
  console.log('╚════════════════════════════════════════════════════════════════╝');
  console.log(`\nTarget: ${supabaseUrl}`);
  console.log(`Timestamp: ${new Date().toISOString()}\n`);
  
  // Run all tests sequentially
  await testSupabaseConnection();
  await testBucketExists();
  await testBucketConfiguration();
  await testUploadPermissions();
  await testRLSPolicies();
  await testCORSConfiguration();
  await testNetworkConnectivity();
  
  // Print summary
  console.log('\n╔════════════════════════════════════════════════════════════════╗');
  console.log('║                      TEST SUMMARY                              ║');
  console.log('╚════════════════════════════════════════════════════════════════╝');
  
  const passCount = testResults.filter(r => r.status === 'PASS').length;
  const failCount = testResults.filter(r => r.status === 'FAIL').length;
  const warnCount = testResults.filter(r => r.status === 'WARN').length;
  const infoCount = testResults.filter(r => r.status === 'INFO').length;
  
  console.log(`\nTotal Tests: ${testResults.length}`);
  console.log(`  ✓ Passed: ${passCount}`);
  console.log(`  ✗ Failed: ${failCount}`);
  console.log(`  ⚠ Warnings: ${warnCount}`);
  console.log(`  ℹ Info: ${infoCount}`);
  
  // Recommendations
  console.log('\n╔════════════════════════════════════════════════════════════════╗');
  console.log('║                   RECOMMENDATIONS                              ║');
  console.log('╚════════════════════════════════════════════════════════════════╝');
  
  const failedTests = testResults.filter(r => r.status === 'FAIL');
  const warningTests = testResults.filter(r => r.status === 'WARN');
  
  if (failedTests.length === 0 && warningTests.length === 0) {
    console.log('\n✓ All tests passed! Storage is properly configured.');
  } else {
    console.log('\nIssues found:');
    
    failedTests.forEach(test => {
      console.log(`\n[CRITICAL] ${test.test}: ${test.message}`);
      if (test.error) console.log(`  Error: ${test.error}`);
    });
    
    warningTests.forEach(test => {
      console.log(`\n[WARNING] ${test.test}: ${test.message}`);
      if (test.error) console.log(`  Details: ${test.error}`);
    });
    
    console.log('\nSuggested fixes:');
    
    if (failedTests.some(t => t.test.includes('Bucket'))) {
      console.log('1. Create the "products" bucket in Supabase Dashboard > Storage');
    }
    
    if (failedTests.some(t => t.test.includes('Upload'))) {
      console.log('2. Add RLS policies to allow authenticated uploads to the products bucket');
      console.log('3. Or disable RLS if public uploads are needed');
    }
    
    if (warningTests.some(t => t.test.includes('Public'))) {
      console.log('4. Set bucket to public access for product images');
    }
  }
  
  console.log('\n');
  
  // Save results to file
  const resultsPath = path.join(__dirname, 'storage-validation-results.json');
  fs.writeFileSync(resultsPath, JSON.stringify({
    timestamp: new Date().toISOString(),
    supabaseUrl,
    summary: {
      total: testResults.length,
      passed: passCount,
      failed: failCount,
      warnings: warnCount,
      info: infoCount,
    },
    results: testResults,
  }, null, 2));
  
  console.log(`Results saved to: ${resultsPath}`);
  
  return testResults;
}

// Run the tests
runAllTests().catch(console.error);
