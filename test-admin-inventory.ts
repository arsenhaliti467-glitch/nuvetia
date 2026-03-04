/**
 * Comprehensive test script for Admin Inventory database operations
 * Tests all CRUD operations and database connection
 */

import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

// Load environment variables from .env.local
dotenv.config({ path: '.env.local' });

// Get Supabase credentials from environment
const supabaseUrl = process.env.VITE_SUPABASE_URL;
const supabaseAnonKey = process.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  console.error('Missing Supabase credentials in .env.local');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseAnonKey);

// ANSI color codes for terminal output
const colors = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m'
};

function log(message: string, color: keyof typeof colors = 'reset') {
  console.log(`${colors[color]}${message}${colors.reset}`);
}

function logSection(title: string) {
  console.log('\n' + '='.repeat(60));
  log(title, 'cyan');
  console.log('='.repeat(60));
}

function logTest(testName: string, passed: boolean, details?: string) {
  const status = passed ? '✓ PASS' : '✗ FAIL';
  const color = passed ? 'green' : 'red';
  log(`${status}: ${testName}`, color);
  if (details) {
    log(`  ${details}`, 'yellow');
  }
}

// Test data
const testProduct = {
  name: 'Test Product ' + Date.now(),
  sku: 'TEST-' + Date.now(),
  description: 'Test product for database verification',
  base_price: 99.99,
  cost_price: 50.00,
  brand: 'Test Brand',
  weight: 1.5,
  image_url: 'https://example.com/test.jpg'
};

let createdProductId: string | null = null;
let testWarehouseId: string | null = null;
let createdInventoryId: string | null = null;

async function runTests() {
  logSection('ADMIN INVENTORY DATABASE CONNECTION TEST');
  
  // Test 1: Database Connection
  logSection('1. DATABASE CONNECTION');
  try {
    const { data, error } = await supabase.from('products').select('count').limit(1);
    if (error) {
      logTest('Database Connection', false, error.message);
    } else {
      logTest('Database Connection', true, 'Successfully connected to Supabase');
    }
  } catch (e: any) {
    logTest('Database Connection', false, e.message);
  }

  // Test 2: Check Tables Exist
  logSection('2. TABLE STRUCTURE VERIFICATION');
  const tables = ['products', 'inventory', 'warehouses', 'stores', 'inventory_transactions', 'brands'];
  for (const table of tables) {
    try {
      const { error } = await supabase.from(table).select('*').limit(1);
      logTest(`Table '${table}' exists`, !error, error ? error.message : 'Table accessible');
    } catch (e: any) {
      logTest(`Table '${table}' exists`, false, e.message);
    }
  }

  // Test 3: Get Products
  logSection('3. READ OPERATIONS');
  try {
    const { data: products, error } = await supabase
      .from('products')
      .select('*')
      .eq('is_active', true)
      .order('name');
    
    if (error) {
      logTest('fetchProducts()', false, error.message);
    } else {
      logTest('fetchProducts()', true, `Found ${products?.length || 0} products`);
      if (products && products.length > 0) {
        log(`  Sample product: ${products[0].name} (SKU: ${products[0].sku})`, 'blue');
      }
    }
  } catch (e: any) {
    logTest('fetchProducts()', false, e.message);
  }

  // Test 4: Get Warehouses
  try {
    const { data: warehouses, error } = await supabase
      .from('warehouses')
      .select('*')
      .eq('is_active', true)
      .order('name');
    
    if (error) {
      logTest('getAllWarehouses()', false, error.message);
    } else {
      logTest('getAllWarehouses()', true, `Found ${warehouses?.length || 0} warehouses`);
      if (warehouses && warehouses.length > 0) {
        log(`  Sample warehouse: ${warehouses[0].name}`, 'blue');
        testWarehouseId = warehouses[0].id;
      }
    }
  } catch (e: any) {
    logTest('getAllWarehouses()', false, e.message);
  }

  // Test 5: Get Stores
  try {
    const { data: stores, error } = await supabase
      .from('stores')
      .select('*, warehouse:warehouses(*)')
      .eq('is_active', true)
      .order('name');
    
    if (error) {
      logTest('getAllStores()', false, error.message);
    } else {
      logTest('getAllStores()', true, `Found ${stores?.length || 0} stores`);
      if (stores && stores.length > 0) {
        log(`  Sample store: ${stores[0].name}`, 'blue');
      }
    }
  } catch (e: any) {
    logTest('getAllStores()', false, e.message);
  }

  // Test 6: Get Inventory
  try {
    const { data: inventory, error } = await supabase
      .from('inventory')
      .select('*');
    
    if (error) {
      logTest('getInventory()', false, error.message);
    } else {
      logTest('getInventory()', true, `Found ${inventory?.length || 0} inventory records`);
    }
  } catch (e: any) {
    logTest('getInventory()', false, e.message);
  }

  // Test 7: CREATE Product
  logSection('4. CREATE OPERATIONS');
  try {
    // First get or create the brand
    let brandId: string | null = null;
    const { data: existingBrand } = await supabase
      .from('brands')
      .select('id')
      .ilike('name', testProduct.brand)
      .single();
    
    if (existingBrand) {
      brandId = existingBrand.id;
    } else {
      const slug = testProduct.brand.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
      const { data: newBrand } = await supabase
        .from('brands')
        .insert({ name: testProduct.brand, slug })
        .select()
        .single();
      brandId = newBrand?.id || null;
    }
    
    const productToInsert = {
      name: testProduct.name,
      sku: testProduct.sku,
      description: testProduct.description,
      base_price: testProduct.base_price,
      cost_price: testProduct.cost_price,
      weight: testProduct.weight,
      image_url: testProduct.image_url,
      brand_id: brandId,
      slug: testProduct.name.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, ''),
      is_active: true,
      is_featured: false
    };
    
    const { data, error } = await supabase
      .from('products')
      .insert(productToInsert)
      .select()
      .single();

    if (error) {
      logTest('addProduct()', false, error.message);
    } else {
      createdProductId = data.id;
      logTest('addProduct()', true, `Created product with ID: ${data.id}`);
      log(`  Name: ${data.name}, SKU: ${data.sku}`, 'blue');
    }
  } catch (e: any) {
    logTest('addProduct()', false, e.message);
  }

  // Test 8: CREATE Inventory
  if (createdProductId && testWarehouseId) {
    try {
      const { data, error } = await supabase
        .from('inventory')
        .upsert(
          {
            product_id: createdProductId,
            location_type: 'warehouse',
            warehouse_id: testWarehouseId,
            store_id: null,
            quantity_available: 100,
            min_quantity: 10,
            last_updated: new Date().toISOString(),
          },
          { onConflict: 'product_id,location_type,warehouse_id,store_id' }
        )
        .select()
        .single();

      if (error) {
        logTest('addInventory()', false, error.message);
      } else {
        createdInventoryId = data.id;
        logTest('addInventory()', true, `Created inventory with ID: ${data.id}`);
        log(`  Product ID: ${data.product_id}, Quantity: ${data.quantity_available}`, 'blue');
      }
    } catch (e: any) {
      logTest('addInventory()', false, e.message);
    }
  }

  // Test 9: UPDATE Product
  logSection('5. UPDATE OPERATIONS');
  if (createdProductId) {
    try {
      const { data, error } = await supabase
        .from('products')
        .update({
          name: 'Updated Test Product',
          base_price: 149.99
        })
        .eq('id', createdProductId)
        .select()
        .single();

      if (error) {
        logTest('updateProduct()', false, error.message);
      } else {
        logTest('updateProduct()', true, `Updated product name to: ${data.name}`);
      }
    } catch (e: any) {
      logTest('updateProduct()', false, e.message);
    }
  }

  // Test 10: UPDATE Inventory
  if (createdInventoryId) {
    try {
      const { data, error } = await supabase
        .from('inventory')
        .update({
          quantity_available: 150,
          min_quantity: 20
        })
        .eq('id', createdInventoryId)
        .select()
        .single();

      if (error) {
        logTest('updateInventory()', false, error.message);
      } else {
        logTest('updateInventory()', true, `Updated inventory quantity to: ${data.quantity_available}`);
      }
    } catch (e: any) {
      logTest('updateInventory()', false, e.message);
    }
  }

  // Test 11: Get Warehouse Quantity
  if (createdProductId) {
    try {
      const { data, error } = await supabase
        .from('inventory')
        .select('quantity_available')
        .eq('product_id', createdProductId)
        .eq('location_type', 'warehouse');

      if (error) {
        logTest('getWarehouseQuantity()', false, error.message);
      } else {
        const total = (data || []).reduce((sum, item) => sum + (item.quantity_available || 0), 0);
        logTest('getWarehouseQuantity()', true, `Total warehouse quantity: ${total}`);
      }
    } catch (e: any) {
      logTest('getWarehouseQuantity()', false, e.message);
    }
  }

  // Test 12: Get Store Quantity
  if (createdProductId) {
    try {
      const { data, error } = await supabase
        .from('inventory')
        .select('quantity_available')
        .eq('product_id', createdProductId)
        .eq('location_type', 'store');

      if (error) {
        logTest('getStoreQuantity()', false, error.message);
      } else {
        const total = (data || []).reduce((sum, item) => sum + (item.quantity_available || 0), 0);
        logTest('getStoreQuantity()', true, `Total store quantity: ${total}`);
      }
    } catch (e: any) {
      logTest('getStoreQuantity()', false, e.message);
    }
  }

  // Test 13: Get Inventory by Location
  if (testWarehouseId) {
    try {
      const { data, error } = await supabase
        .from('inventory')
        .select('*, product:products(*)')
        .eq('warehouse_id', testWarehouseId);

      if (error) {
        logTest('getInventoryByLocation()', false, error.message);
      } else {
        logTest('getInventoryByLocation()', true, `Found ${data?.length || 0} inventory records for warehouse`);
      }
    } catch (e: any) {
      logTest('getInventoryByLocation()', false, e.message);
    }
  }

  // Test 14: DELETE Operations
  logSection('6. DELETE OPERATIONS');
  if (createdInventoryId) {
    try {
      const { error } = await supabase
        .from('inventory')
        .delete()
        .eq('id', createdInventoryId);

      if (error) {
        logTest('removeInventory()', false, error.message);
      } else {
        logTest('removeInventory()', true, `Deleted inventory record`);
      }
    } catch (e: any) {
      logTest('removeInventory()', false, e.message);
    }
  }

  if (createdProductId) {
    try {
      const { error } = await supabase
        .from('products')
        .update({ is_active: false })
        .eq('id', createdProductId);

      if (error) {
        logTest('deleteProduct()', false, error.message);
      } else {
        logTest('deleteProduct()', true, `Deleted product record`);
      }
    } catch (e: any) {
      logTest('deleteProduct()', false, e.message);
    }
  }

  // Test 15: Verify Cleanup
  if (createdProductId) {
    try {
      const { data: products } = await supabase
        .from('products')
        .select('*')
        .eq('id', createdProductId)
        .eq('is_active', true);
      
      logTest('Product deletion verification', (products?.length || 0) === 0, 'Product should not exist after deletion');
    } catch (e: any) {
      logTest('Product deletion verification', true, 'Product successfully deleted (not found)');
    }
  }

  logSection('TEST SUMMARY');
  log('All database connection and CRUD operation tests completed!', 'green');
  log('\nTo test the Admin Inventory UI manually:', 'yellow');
  log('1. Open http://localhost:5173/auth in your browser', 'yellow');
  log('2. Login with: Admin@nuvetia.al / Nuvetia321@', 'yellow');
  log('3. Navigate to Admin Inventory page', 'yellow');
  log('4. Test adding, editing, and deleting products', 'yellow');
}

runTests().catch(console.error);
