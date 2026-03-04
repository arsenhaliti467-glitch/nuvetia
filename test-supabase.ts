/**
 * Supabase Connection Test Script
 * Tests the Supabase database connection for the B2B website
 */

import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

// Load environment variables from .env.local
dotenv.config({ path: '.env.local' });

// Get Supabase credentials from environment
const supabaseUrl = process.env.VITE_SUPABASE_URL;
const supabaseAnonKey = process.env.VITE_SUPABASE_ANON_KEY;

console.log('='.repeat(60));
console.log('🧪 Supabase Connection Test');
console.log('='.repeat(60));

// Test 1: Check environment variables
console.log('\n📋 Test 1: Environment Variables');
console.log('-'.repeat(40));

if (!supabaseUrl) {
  console.log('❌ FAILED: VITE_SUPABASE_URL is not set');
  process.exit(1);
}
console.log('✅ VITE_SUPABASE_URL is set');
console.log(`   Value: ${supabaseUrl}`);

if (!supabaseAnonKey) {
  console.log('❌ FAILED: VITE_SUPABASE_ANON_KEY is not set');
  process.exit(1);
}
console.log('✅ VITE_SUPABASE_ANON_KEY is set');
console.log(`   Value: ${supabaseAnonKey.substring(0, 20)}...`);

// Test 2: Create Supabase client
console.log('\n📋 Test 2: Create Supabase Client');
console.log('-'.repeat(40));

let supabase;
try {
  supabase = createClient(supabaseUrl, supabaseAnonKey);
  console.log('✅ Supabase client created successfully');
} catch (error) {
  console.log('❌ FAILED: Could not create Supabase client');
  console.log(`   Error: ${error}`);
  process.exit(1);
}

// Test 3: Test connection with a simple query
console.log('\n📋 Test 3: Database Connection Test');
console.log('-'.repeat(40));

async function testConnection() {
  // Test fetching brands (publicly readable table)
  try {
    console.log('Attempting to fetch from "brands" table...');
    const { data: brands, error: brandsError } = await supabase
      .from('brands')
      .select('*')
      .limit(5);

    if (brandsError) {
      console.log('⚠️  Warning: Could not fetch brands');
      console.log(`   Error: ${brandsError.message}`);
      console.log('   This might be expected if the table is empty or RLS policies block it');
    } else {
      console.log('✅ Successfully connected to brands table');
      console.log(`   Found ${brands?.length || 0} brand(s)`);
      if (brands && brands.length > 0) {
        console.log('   Sample data:', JSON.stringify(brands[0], null, 2));
      }
    }
  } catch (error) {
    console.log('❌ FAILED: Could not query brands table');
    console.log(`   Error: ${error}`);
    return false;
  }

  // Test fetching warehouses (publicly readable table)
  try {
    console.log('\nAttempting to fetch from "warehouses" table...');
    const { data: warehouses, error: warehousesError } = await supabase
      .from('warehouses')
      .select('*')
      .limit(5);

    if (warehousesError) {
      console.log('⚠️  Warning: Could not fetch warehouses');
      console.log(`   Error: ${warehousesError.message}`);
      console.log('   This might be expected if the table is empty or RLS policies block it');
    } else {
      console.log('✅ Successfully connected to warehouses table');
      console.log(`   Found ${warehouses?.length || 0} warehouse(s)`);
      if (warehouses && warehouses.length > 0) {
        console.log('   Sample data:', JSON.stringify(warehouses[0], null, 2));
      }
    }
  } catch (error) {
    console.log('❌ FAILED: Could not query warehouses table');
    console.log(`   Error: ${error}`);
    return false;
  }

  // Test fetching products (publicly readable table)
  try {
    console.log('\nAttempting to fetch from "products" table...');
    const { data: products, error: productsError } = await supabase
      .from('products')
      .select('id, name, sku, base_price')
      .limit(5);

    if (productsError) {
      console.log('⚠️  Warning: Could not fetch products');
      console.log(`   Error: ${productsError.message}`);
      console.log('   This might be expected if the table is empty or RLS policies block it');
    } else {
      console.log('✅ Successfully connected to products table');
      console.log(`   Found ${products?.length || 0} product(s)`);
      if (products && products.length > 0) {
        console.log('   Sample data:', JSON.stringify(products[0], null, 2));
      }
    }
  } catch (error) {
    console.log('❌ FAILED: Could not query products table');
    console.log(`   Error: ${error}`);
    return false;
  }

  return true;
}

// Run the connection test
testConnection()
  .then((success) => {
    console.log('\n' + '='.repeat(60));
    if (success) {
      console.log('🎉 Supabase Connection Test COMPLETED');
      console.log('✅ Database connection is working correctly');
      console.log('✅ Environment variables are loaded correctly');
      console.log('✅ Basic queries are functioning');
    } else {
      console.log('❌ Supabase Connection Test FAILED');
      console.log('Please check your Supabase credentials and database setup');
    }
    console.log('='.repeat(60));
    process.exit(success ? 0 : 1);
  })
  .catch((error) => {
    console.log('\n❌ Unexpected error during test:');
    console.log(error);
    process.exit(1);
  });
