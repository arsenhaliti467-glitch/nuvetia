/**
 * Migration Script: Transfer data from Supabase to Prisma
 * 
 * Usage: npx tsx scripts/migrate-from-supabase.ts
 * 
 * This script:
 * 1. Connects to Supabase and fetches ALL data from each table
 * 2. Inserts the data into Prisma PostgreSQL database
 * 3. Handles relationships correctly (order of insertion matters)
 * 4. Logs progress and handles errors gracefully
 */

import 'dotenv/config';
import { config } from 'dotenv';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import pg from 'pg';
import path from 'path';

// Load .env.local explicitly
config({ path: path.resolve(process.cwd(), '.env.local') });
// Also load .env
config({ path: path.resolve(process.cwd(), '.env') });

const { Pool } = pg;

// ============================================
// Configuration - Read from .env.local
// ============================================

const supabaseUrl = process.env.VITE_SUPABASE_URL;
const supabaseAnonKey = process.env.VITE_SUPABASE_ANON_KEY;
const databaseUrl = process.env.DATABASE_URL;

if (!supabaseUrl || !supabaseAnonKey) {
  console.error('❌ Missing Supabase credentials in .env.local');
  console.error('   VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are required');
  process.exit(1);
}

if (!databaseUrl) {
  console.error('❌ Missing DATABASE_URL in .env');
  process.exit(1);
}

console.log('🚀 Starting migration from Supabase to Prisma...\n');

// ============================================
// Initialize Clients
// ============================================

// Supabase client
const supabase: SupabaseClient = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});

// Prisma client
const pool = new Pool({ 
  connectionString: databaseUrl,
  ssl: {
    rejectUnauthorized: false
  }
});
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ 
  adapter,
  log: ['error', 'warn'],
});

// ============================================
// Helper Functions
// ============================================

async function fetchFromSupabase<T = any>(table: string): Promise<T[]> {
  const { data, error } = await supabase.from(table).select('*');
  
  if (error) {
    console.error(`   ❌ Error fetching ${table}:`, error.message);
    throw error;
  }
  
  console.log(`   ✅ Fetched ${data?.length || 0} records from ${table}`);
  return data as T[] || [];
}

function convertDecimal(value: string | number | null): string | null {
  if (value === null || value === undefined) return null;
  return String(value);
}

// ============================================
// Migration Functions
// ============================================

async function migrateUsers(): Promise<void> {
  console.log('\n📦 Migrating users...');
  const data = await fetchFromSupabase('users');
  
  if (data.length === 0) {
    console.log('   ⏭️  No users to migrate');
    return;
  }

  let inserted = 0;
  for (const row of data as any[]) {
    try {
      await prisma.$executeRaw`
        INSERT INTO users (id, email, password_hash, first_name, last_name, phone, role, is_active, email_verified_at, last_login_at, created_at, updated_at)
        VALUES (${row.id}, ${row.email}, ${row.password_hash}, ${row.first_name}, ${row.last_name}, ${row.phone}, ${row.role}, ${row.is_active}, ${row.email_verified_at ? new Date(row.email_verified_at) : null}, ${row.last_login_at ? new Date(row.last_login_at) : null}, ${new Date(row.created_at)}, ${new Date(row.updated_at)})
        ON CONFLICT (id) DO UPDATE SET
          email = EXCLUDED.email,
          password_hash = EXCLUDED.password_hash,
          first_name = EXCLUDED.first_name,
          last_name = EXCLUDED.last_name,
          phone = EXCLUDED.phone,
          role = EXCLUDED.role,
          is_active = EXCLUDED.is_active,
          email_verified_at = EXCLUDED.email_verified_at,
          last_login_at = EXCLUDED.last_login_at,
          updated_at = EXCLUDED.updated_at
      `;
      inserted++;
    } catch (e) {
      console.error(`   ❌ Failed to insert user ${row.id}:`, (e as Error).message);
    }
  }
  console.log(`   ✅ Inserted ${inserted} users`);
}

async function migrateBusinesses(): Promise<void> {
  console.log('\n📦 Migrating businesses...');
  const data = await fetchFromSupabase('businesses');
  
  if (data.length === 0) {
    console.log('   ⏭️  No businesses to migrate');
    return;
  }

  let inserted = 0;
  for (const row of data as any[]) {
    try {
      await prisma.$executeRaw`
        INSERT INTO businesses (id, user_id, business_name, business_email, business_phone, tax_id, registration_number, business_type, website, description, logo_url, address_line1, address_line2, city, state, postal_code, country, status, verified_at, created_at, updated_at)
        VALUES (${row.id}, ${row.user_id}, ${row.business_name}, ${row.business_email}, ${row.business_phone}, ${row.tax_id}, ${row.registration_number}, ${row.business_type}, ${row.website}, ${row.description}, ${row.logo_url}, ${row.address_line1}, ${row.address_line2}, ${row.city}, ${row.state}, ${row.postal_code}, ${row.country}, ${row.status}, ${row.verified_at ? new Date(row.verified_at) : null}, ${new Date(row.created_at)}, ${new Date(row.updated_at)})
        ON CONFLICT (id) DO UPDATE SET
          user_id = EXCLUDED.user_id,
          business_name = EXCLUDED.business_name,
          business_email = EXCLUDED.business_email,
          business_phone = EXCLUDED.business_phone,
          tax_id = EXCLUDED.tax_id,
          registration_number = EXCLUDED.registration_number,
          business_type = EXCLUDED.business_type,
          website = EXCLUDED.website,
          description = EXCLUDED.description,
          logo_url = EXCLUDED.logo_url,
          address_line1 = EXCLUDED.address_line1,
          address_line2 = EXCLUDED.address_line2,
          city = EXCLUDED.city,
          state = EXCLUDED.state,
          postal_code = EXCLUDED.postal_code,
          country = EXCLUDED.country,
          status = EXCLUDED.status,
          verified_at = EXCLUDED.verified_at,
          updated_at = EXCLUDED.updated_at
      `;
      inserted++;
    } catch (e) {
      console.error(`   ❌ Failed to insert business ${row.id}:`, (e as Error).message);
    }
  }
  console.log(`   ✅ Inserted ${inserted} businesses`);
}

async function migrateBrands(): Promise<void> {
  console.log('\n📦 Migrating brands...');
  const data = await fetchFromSupabase('brands');
  
  if (data.length === 0) {
    console.log('   ⏭️  No brands to migrate');
    return;
  }

  let inserted = 0;
  for (const row of data as any[]) {
    try {
      await prisma.$executeRaw`
        INSERT INTO brands (id, name, slug, description, logo_url, website, is_active, created_at, updated_at)
        VALUES (${row.id}, ${row.name}, ${row.slug}, ${row.description}, ${row.logo_url}, ${row.website}, ${row.is_active}, ${new Date(row.created_at)}, ${new Date(row.updated_at)})
        ON CONFLICT (id) DO UPDATE SET
          name = EXCLUDED.name,
          slug = EXCLUDED.slug,
          description = EXCLUDED.description,
          logo_url = EXCLUDED.logo_url,
          website = EXCLUDED.website,
          is_active = EXCLUDED.is_active,
          updated_at = EXCLUDED.updated_at
      `;
      inserted++;
    } catch (e) {
      console.error(`   ❌ Failed to insert brand ${row.id}:`, (e as Error).message);
    }
  }
  console.log(`   ✅ Inserted ${inserted} brands`);
}

async function migrateWarehouses(): Promise<void> {
  console.log('\n📦 Migrating warehouses...');
  const data = await fetchFromSupabase('warehouses');
  
  if (data.length === 0) {
    console.log('   ⏭️  No warehouses to migrate');
    return;
  }

  let inserted = 0;
  for (const row of data as any[]) {
    try {
      const operatingHours = row.operating_hours ? JSON.stringify(row.operating_hours) : null;
      await prisma.$executeRaw`
        INSERT INTO warehouses (id, name, code, address_line1, address_line2, city, state, postal_code, country, contact_name, contact_phone, contact_email, operating_hours, is_active, is_primary, created_at, updated_at)
        VALUES (${row.id}, ${row.name}, ${row.code}, ${row.address_line1}, ${row.address_line2}, ${row.city}, ${row.state}, ${row.postal_code}, ${row.country}, ${row.contact_name}, ${row.contact_phone}, ${row.contact_email}, ${operatingHours}::jsonb, ${row.is_active}, ${row.is_primary}, ${new Date(row.created_at)}, ${new Date(row.updated_at)})
        ON CONFLICT (id) DO UPDATE SET
          name = EXCLUDED.name,
          code = EXCLUDED.code,
          address_line1 = EXCLUDED.address_line1,
          address_line2 = EXCLUDED.address_line2,
          city = EXCLUDED.city,
          state = EXCLUDED.state,
          postal_code = EXCLUDED.postal_code,
          country = EXCLUDED.country,
          contact_name = EXCLUDED.contact_name,
          contact_phone = EXCLUDED.contact_phone,
          contact_email = EXCLUDED.contact_email,
          operating_hours = EXCLUDED.operating_hours,
          is_active = EXCLUDED.is_active,
          is_primary = EXCLUDED.is_primary,
          updated_at = EXCLUDED.updated_at
      `;
      inserted++;
    } catch (e) {
      console.error(`   ❌ Failed to insert warehouse ${row.id}:`, (e as Error).message);
    }
  }
  console.log(`   ✅ Inserted ${inserted} warehouses`);
}

async function migrateStores(): Promise<void> {
  console.log('\n📦 Migrating stores...');
  const data = await fetchFromSupabase('stores');
  
  if (data.length === 0) {
    console.log('   ⏭️  No stores to migrate');
    return;
  }

  let inserted = 0;
  for (const row of data as any[]) {
    try {
      const operatingHours = row.operating_hours ? JSON.stringify(row.operating_hours) : null;
      await prisma.$executeRaw`
        INSERT INTO stores (id, name, code, warehouse_id, address_line1, address_line2, city, state, postal_code, country, contact_name, contact_phone, contact_email, operating_hours, is_active, created_at, updated_at)
        VALUES (${row.id}, ${row.name}, ${row.code}, ${row.warehouse_id}, ${row.address_line1}, ${row.address_line2}, ${row.city}, ${row.state}, ${row.postal_code}, ${row.country}, ${row.contact_name}, ${row.contact_phone}, ${row.contact_email}, ${operatingHours}::jsonb, ${row.is_active}, ${new Date(row.created_at)}, ${new Date(row.updated_at)})
        ON CONFLICT (id) DO UPDATE SET
          name = EXCLUDED.name,
          code = EXCLUDED.code,
          warehouse_id = EXCLUDED.warehouse_id,
          address_line1 = EXCLUDED.address_line1,
          address_line2 = EXCLUDED.address_line2,
          city = EXCLUDED.city,
          state = EXCLUDED.state,
          postal_code = EXCLUDED.postal_code,
          country = EXCLUDED.country,
          contact_name = EXCLUDED.contact_name,
          contact_phone = EXCLUDED.contact_phone,
          contact_email = EXCLUDED.contact_email,
          operating_hours = EXCLUDED.operating_hours,
          is_active = EXCLUDED.is_active,
          updated_at = EXCLUDED.updated_at
      `;
      inserted++;
    } catch (e) {
      console.error(`   ❌ Failed to insert store ${row.id}:`, (e as Error).message);
    }
  }
  console.log(`   ✅ Inserted ${inserted} stores`);
}

async function migrateProducts(): Promise<void> {
  console.log('\n📦 Migrating products...');
  const data = await fetchFromSupabase('products');
  
  if (data.length === 0) {
    console.log('   ⏭️  No products to migrate');
    return;
  }

  let inserted = 0;
  for (const row of data as any[]) {
    try {
      await prisma.$executeRaw`
        INSERT INTO products (id, sku, name, slug, description, short_description, brand_id, business_id, category_id, base_price, cost_price, compare_at_price, weight, weight_unit, dimensions_length, dimensions_width, dimensions_height, dimensions_unit, image_url, is_active, is_featured, min_order_quantity, max_order_quantity, lead_time_days, created_at, updated_at)
        VALUES (
          ${row.id}, ${row.sku}, ${row.name}, ${row.slug}, ${row.description}, ${row.short_description}, 
          ${row.brand_id}, ${row.business_id}, ${row.category_id}, 
          ${convertDecimal(row.base_price)}::decimal(10,2), ${convertDecimal(row.cost_price)}::decimal(10,2), ${convertDecimal(row.compare_at_price)}::decimal(10,2), 
          ${convertDecimal(row.weight)}::decimal(8,2), ${row.weight_unit}, 
          ${convertDecimal(row.dimensions_length)}::decimal(10,2), ${convertDecimal(row.dimensions_width)}::decimal(10,2), ${convertDecimal(row.dimensions_height)}::decimal(10,2), ${row.dimensions_unit}, 
          ${row.image_url}, ${row.is_active}, ${row.is_featured}, 
          ${row.min_order_quantity}, ${row.max_order_quantity}, ${row.lead_time_days}, 
          ${new Date(row.created_at)}, ${new Date(row.updated_at)}
        )
        ON CONFLICT (id) DO UPDATE SET
          sku = EXCLUDED.sku,
          name = EXCLUDED.name,
          slug = EXCLUDED.slug,
          description = EXCLUDED.description,
          short_description = EXCLUDED.short_description,
          brand_id = EXCLUDED.brand_id,
          business_id = EXCLUDED.business_id,
          category_id = EXCLUDED.category_id,
          base_price = EXCLUDED.base_price,
          cost_price = EXCLUDED.cost_price,
          compare_at_price = EXCLUDED.compare_at_price,
          weight = EXCLUDED.weight,
          weight_unit = EXCLUDED.weight_unit,
          dimensions_length = EXCLUDED.dimensions_length,
          dimensions_width = EXCLUDED.dimensions_width,
          dimensions_height = EXCLUDED.dimensions_height,
          dimensions_unit = EXCLUDED.dimensions_unit,
          image_url = EXCLUDED.image_url,
          is_active = EXCLUDED.is_active,
          is_featured = EXCLUDED.is_featured,
          min_order_quantity = EXCLUDED.min_order_quantity,
          max_order_quantity = EXCLUDED.max_order_quantity,
          lead_time_days = EXCLUDED.lead_time_days,
          updated_at = EXCLUDED.updated_at
      `;
      inserted++;
    } catch (e) {
      console.error(`   ❌ Failed to insert product ${row.id}:`, (e as Error).message);
    }
  }
  console.log(`   ✅ Inserted ${inserted} products`);
}

async function migrateProductImages(): Promise<void> {
  console.log('\n📦 Migrating product_images...');
  const data = await fetchFromSupabase('product_images');
  
  if (data.length === 0) {
    console.log('   ⏭️  No product_images to migrate');
    return;
  }

  let inserted = 0;
  for (const row of data as any[]) {
    try {
      await prisma.$executeRaw`
        INSERT INTO product_images (id, product_id, image_url, alt_text, sort_order, is_primary, file_size, file_type, created_at, updated_at)
        VALUES (${row.id}, ${row.product_id}, ${row.image_url}, ${row.alt_text}, ${row.sort_order}, ${row.is_primary}, ${row.file_size}, ${row.file_type}, ${new Date(row.created_at)}, ${new Date(row.updated_at)})
        ON CONFLICT (id) DO UPDATE SET
          product_id = EXCLUDED.product_id,
          image_url = EXCLUDED.image_url,
          alt_text = EXCLUDED.alt_text,
          sort_order = EXCLUDED.sort_order,
          is_primary = EXCLUDED.is_primary,
          file_size = EXCLUDED.file_size,
          file_type = EXCLUDED.file_type,
          updated_at = EXCLUDED.updated_at
      `;
      inserted++;
    } catch (e) {
      console.error(`   ❌ Failed to insert product_image ${row.id}:`, (e as Error).message);
    }
  }
  console.log(`   ✅ Inserted ${inserted} product_images`);
}

async function migrateInventory(): Promise<void> {
  console.log('\n📦 Migrating inventory...');
  const data = await fetchFromSupabase('inventory');
  
  if (data.length === 0) {
    console.log('   ⏭️  No inventory to migrate');
    return;
  }

  let inserted = 0;
  for (const row of data as any[]) {
    try {
      // In Supabase: quantity_on_hand is a GENERATED column (computed from quantity_available + quantity_reserved)
      // In Prisma: quantityOnHand maps to quantity_on_hands (plural) which is NOT generated
      // We need to compute it ourselves or let Prisma handle it
      const quantityOnHand = (row.quantity_available || 0) + (row.quantity_reserved || 0);
      
      await prisma.$executeRaw`
        INSERT INTO inventory (id, product_id, location_type, warehouse_id, store_id, quantity_available, quantity_reserved, quantity_on_hands, reorder_level, reorder_quantity, min_quantity, status, last_restocked_at, last_updated, created_at, updated_at)
        VALUES (${row.id}, ${row.product_id}, ${row.location_type}, ${row.warehouse_id}, ${row.store_id}, ${row.quantity_available}, ${row.quantity_reserved}, ${quantityOnHand}, ${row.reorder_level}, ${row.reorder_quantity}, ${row.min_quantity}, ${row.status}, ${row.last_restocked_at ? new Date(row.last_restocked_at) : null}, ${new Date(row.last_updated)}, ${new Date(row.created_at)}, ${new Date(row.updated_at)})
        ON CONFLICT (id) DO UPDATE SET
          product_id = EXCLUDED.product_id,
          location_type = EXCLUDED.location_type,
          warehouse_id = EXCLUDED.warehouse_id,
          store_id = EXCLUDED.store_id,
          quantity_available = EXCLUDED.quantity_available,
          quantity_reserved = EXCLUDED.quantity_reserved,
          quantity_on_hands = EXCLUDED.quantity_on_hands,
          reorder_level = EXCLUDED.reorder_level,
          reorder_quantity = EXCLUDED.reorder_quantity,
          min_quantity = EXCLUDED.min_quantity,
          status = EXCLUDED.status,
          last_restocked_at = EXCLUDED.last_restocked_at,
          last_updated = EXCLUDED.last_updated,
          updated_at = EXCLUDED.updated_at
      `;
      inserted++;
    } catch (e) {
      console.error(`   ❌ Failed to insert inventory ${row.id}:`, (e as Error).message);
    }
  }
  console.log(`   ✅ Inserted ${inserted} inventory records`);
}

async function migrateInventoryTransactions(): Promise<void> {
  console.log('\n📦 Migrating inventory_transactions...');
  const data = await fetchFromSupabase('inventory_transactions');
  
  if (data.length === 0) {
    console.log('   ⏭️  No inventory_transactions to migrate');
    return;
  }

  let inserted = 0;
  let skipped = 0;
  for (const row of data as any[]) {
    try {
      await prisma.$executeRaw`
        INSERT INTO inventory_transactions (id, product_id, location_type, location_id, transaction_type, quantity_change, previous_quantity, new_quantity, reference_id, reference_type, notes, created_by, created_at)
        VALUES (${row.id}, ${row.product_id}, ${row.location_type}, ${row.location_id}, ${row.transaction_type}, ${row.quantity_change}, ${row.previous_quantity}, ${row.new_quantity}, ${row.reference_id}, ${row.reference_type}, ${row.notes}, ${row.created_by}, ${new Date(row.created_at)})
        ON CONFLICT (id) DO UPDATE SET
          product_id = EXCLUDED.product_id,
          location_type = EXCLUDED.location_type,
          location_id = EXCLUDED.location_id,
          transaction_type = EXCLUDED.transaction_type,
          quantity_change = EXCLUDED.quantity_change,
          previous_quantity = EXCLUDED.previous_quantity,
          new_quantity = EXCLUDED.new_quantity,
          reference_id = EXCLUDED.reference_id,
          reference_type = EXCLUDED.reference_type,
          notes = EXCLUDED.notes,
          created_by = EXCLUDED.created_by
      `;
      inserted++;
    } catch (e) {
      const errorMessage = (e as Error).message;
      // Check for FK constraint errors - skip if parent record doesn't exist
      if (errorMessage.includes('foreign key') || errorMessage.includes('violates foreign key') || errorMessage.includes('not present in table')) {
        console.error(`   ⚠️  Skipping inventory_transaction ${row.id} - FK constraint failed (missing product or user):`, errorMessage);
        skipped++;
      } else {
        console.error(`   ❌ Failed to insert inventory_transaction ${row.id}:`, errorMessage);
      }
    }
  }
  console.log(`   ✅ Inserted ${inserted} inventory_transactions${skipped > 0 ? `, skipped ${skipped} due to FK constraints` : ''}`);
}

async function migrateOrders(): Promise<void> {
  console.log('\n📦 Migrating orders...');
  const data = await fetchFromSupabase('orders');
  
  if (data.length === 0) {
    console.log('   ⏭️  No orders to migrate');
    return;
  }

  let inserted = 0;
  let skipped = 0;
  for (const row of data as any[]) {
    try {
      // NOTE: Prisma schema does NOT have payment_status column - skipping it
      // Supabase has payment_status but we only migrate fields that exist in Prisma
      await prisma.$executeRaw`
        INSERT INTO orders (id, order_number, user_id, business_id, customer_name, customer_email, customer_phone, customer_address, status, subtotal, tax_amount, shipping_amount, discount_amount, total_amount, shipping_address_line1, shipping_address_line2, shipping_city, shipping_state, shipping_postal_code, shipping_country, shipping_method, tracking_number, notes, ordered_at, confirmed_at, shipped_at, delivered_at, created_at, updated_at)
        VALUES (
          ${row.id}, ${row.order_number}, ${row.user_id}, ${row.business_id}, 
          ${row.customer_name}, ${row.customer_email}, ${row.customer_phone}, ${row.customer_address}, 
          ${row.status}, 
          ${convertDecimal(row.subtotal)}::decimal(10,2), ${convertDecimal(row.tax_amount)}::decimal(10,2), ${convertDecimal(row.shipping_amount)}::decimal(10,2), ${convertDecimal(row.discount_amount)}::decimal(10,2), ${convertDecimal(row.total_amount)}::decimal(10,2), 
          ${row.shipping_address_line1}, ${row.shipping_address_line2}, ${row.shipping_city}, ${row.shipping_state}, ${row.shipping_postal_code}, ${row.shipping_country}, 
          ${row.shipping_method}, ${row.tracking_number}, ${row.notes}, 
          ${row.ordered_at ? new Date(row.ordered_at) : null}, ${row.confirmed_at ? new Date(row.confirmed_at) : null}, ${row.shipped_at ? new Date(row.shipped_at) : null}, ${row.delivered_at ? new Date(row.delivered_at) : null}, 
          ${new Date(row.created_at)}, ${new Date(row.updated_at)}
        )
        ON CONFLICT (id) DO UPDATE SET
          order_number = EXCLUDED.order_number,
          user_id = EXCLUDED.user_id,
          business_id = EXCLUDED.business_id,
          customer_name = EXCLUDED.customer_name,
          customer_email = EXCLUDED.customer_email,
          customer_phone = EXCLUDED.customer_phone,
          customer_address = EXCLUDED.customer_address,
          status = EXCLUDED.status,
          subtotal = EXCLUDED.subtotal,
          tax_amount = EXCLUDED.tax_amount,
          shipping_amount = EXCLUDED.shipping_amount,
          discount_amount = EXCLUDED.discount_amount,
          total_amount = EXCLUDED.total_amount,
          shipping_address_line1 = EXCLUDED.shipping_address_line1,
          shipping_address_line2 = EXCLUDED.shipping_address_line2,
          shipping_city = EXCLUDED.shipping_city,
          shipping_state = EXCLUDED.shipping_state,
          shipping_postal_code = EXCLUDED.shipping_postal_code,
          shipping_country = EXCLUDED.shipping_country,
          shipping_method = EXCLUDED.shipping_method,
          tracking_number = EXCLUDED.tracking_number,
          notes = EXCLUDED.notes,
          ordered_at = EXCLUDED.ordered_at,
          confirmed_at = EXCLUDED.confirmed_at,
          shipped_at = EXCLUDED.shipped_at,
          delivered_at = EXCLUDED.delivered_at,
          updated_at = EXCLUDED.updated_at
      `;
      inserted++;
    } catch (e) {
      const errorMessage = (e as Error).message;
      // Check for FK constraint errors - skip if parent record doesn't exist
      if (errorMessage.includes('foreign key') || errorMessage.includes('violates foreign key')) {
        console.error(`   ⚠️  Skipping order ${row.id} - FK constraint failed (missing user or business):`, errorMessage);
        skipped++;
      } else {
        console.error(`   ❌ Failed to insert order ${row.id}:`, errorMessage);
      }
    }
  }
  console.log(`   ✅ Inserted ${inserted} orders${skipped > 0 ? `, skipped ${skipped} due to FK constraints` : ''}`);
}

async function migrateOrderItems(): Promise<void> {
  console.log('\n📦 Migrating order_items...');
  const data = await fetchFromSupabase('order_items');
  
  if (data.length === 0) {
    console.log('   ⏭️  No order_items to migrate');
    return;
  }

  let inserted = 0;
  let skipped = 0;
  for (const row of data as any[]) {
    try {
      await prisma.$executeRaw`
        INSERT INTO order_items (id, order_id, product_id, product_name, warehouse_id, quantity, unit_price, subtotal, discount_amount, tax_amount, total_amount, notes, created_at)
        VALUES (
          ${row.id}, ${row.order_id}, ${row.product_id}, ${row.product_name}, ${row.warehouse_id}, 
          ${row.quantity}, 
          ${convertDecimal(row.unit_price)}::decimal(10,2), ${convertDecimal(row.subtotal)}::decimal(10,2), ${convertDecimal(row.discount_amount)}::decimal(10,2), ${convertDecimal(row.tax_amount)}::decimal(10,2), ${convertDecimal(row.total_amount)}::decimal(10,2), 
          ${row.notes}, 
          ${new Date(row.created_at)}
        )
        ON CONFLICT (id) DO UPDATE SET
          order_id = EXCLUDED.order_id,
          product_id = EXCLUDED.product_id,
          product_name = EXCLUDED.product_name,
          warehouse_id = EXCLUDED.warehouse_id,
          quantity = EXCLUDED.quantity,
          unit_price = EXCLUDED.unit_price,
          subtotal = EXCLUDED.subtotal,
          discount_amount = EXCLUDED.discount_amount,
          tax_amount = EXCLUDED.tax_amount,
          total_amount = EXCLUDED.total_amount,
          notes = EXCLUDED.notes
      `;
      inserted++;
    } catch (e) {
      const errorMessage = (e as Error).message;
      // Check for FK constraint errors - skip if parent record doesn't exist
      if (errorMessage.includes('foreign key') || errorMessage.includes('violates foreign key') || errorMessage.includes('not present in table')) {
        console.error(`   ⚠️  Skipping order_item ${row.id} - FK constraint failed (missing order, product, or warehouse):`, errorMessage);
        skipped++;
      } else {
        console.error(`   ❌ Failed to insert order_item ${row.id}:`, errorMessage);
      }
    }
  }
  console.log(`   ✅ Inserted ${inserted} order_items${skipped > 0 ? `, skipped ${skipped} due to FK constraints` : ''}`);
}

async function migrateNotifications(): Promise<void> {
  console.log('\n📦 Migrating notifications...');
  const data = await fetchFromSupabase('notifications');
  
  if (data.length === 0) {
    console.log('   ⏭️  No notifications to migrate');
    return;
  }

  let inserted = 0;
  for (const row of data as any[]) {
    try {
      const notificationData = row.data ? JSON.stringify(row.data) : null;
      await prisma.$executeRaw`
        INSERT INTO notifications (id, user_id, type, title, message, data, is_read, read_at, created_at)
        VALUES (${row.id}, ${row.user_id}, ${row.type}, ${row.title}, ${row.message}, ${notificationData}::jsonb, ${row.is_read}, ${row.read_at ? new Date(row.read_at) : null}, ${new Date(row.created_at)})
        ON CONFLICT (id) DO UPDATE SET
          user_id = EXCLUDED.user_id,
          type = EXCLUDED.type,
          title = EXCLUDED.title,
          message = EXCLUDED.message,
          data = EXCLUDED.data,
          is_read = EXCLUDED.is_read,
          read_at = EXCLUDED.read_at
      `;
      inserted++;
    } catch (e) {
      console.error(`   ❌ Failed to insert notification ${row.id}:`, (e as Error).message);
    }
  }
  console.log(`   ✅ Inserted ${inserted} notifications`);
}

async function migratePasswordResets(): Promise<void> {
  console.log('\n📦 Migrating password_resets...');
  const data = await fetchFromSupabase('password_resets');
  
  if (data.length === 0) {
    console.log('   ⏭️  No password_resets to migrate');
    return;
  }

  let inserted = 0;
  for (const row of data as any[]) {
    try {
      await prisma.$executeRaw`
        INSERT INTO password_resets (id, email, token, expires_at, created_at, used_at)
        VALUES (${row.id}, ${row.email}, ${row.token}, ${new Date(row.expires_at)}, ${new Date(row.created_at)}, ${row.used_at ? new Date(row.used_at) : null})
        ON CONFLICT (id) DO UPDATE SET
          email = EXCLUDED.email,
          token = EXCLUDED.token,
          expires_at = EXCLUDED.expires_at,
          used_at = EXCLUDED.used_at
      `;
      inserted++;
    } catch (e) {
      console.error(`   ❌ Failed to insert password_reset ${row.id}:`, (e as Error).message);
    }
  }
  console.log(`   ✅ Inserted ${inserted} password_resets`);
}

async function migrateSupplierSearches(): Promise<void> {
  console.log('\n📦 Migrating supplier_searches...');
  const data = await fetchFromSupabase('supplier_searches');
  
  if (data.length === 0) {
    console.log('   ⏭️  No supplier_searches to migrate');
    return;
  }

  let inserted = 0;
  for (const row of data as any[]) {
    try {
      const filters = row.filters ? JSON.stringify(row.filters) : null;
      await prisma.$executeRaw`
        INSERT INTO supplier_searches (id, user_id, search_query, filters, results_count, session_id, created_at)
        VALUES (${row.id}, ${row.user_id}, ${row.search_query}, ${filters}::jsonb, ${row.results_count}, ${row.session_id}, ${new Date(row.created_at)})
        ON CONFLICT (id) DO UPDATE SET
          user_id = EXCLUDED.user_id,
          search_query = EXCLUDED.search_query,
          filters = EXCLUDED.filters,
          results_count = EXCLUDED.results_count,
          session_id = EXCLUDED.session_id
      `;
      inserted++;
    } catch (e) {
      console.error(`   ❌ Failed to insert supplier_search ${row.id}:`, (e as Error).message);
    }
  }
  console.log(`   ✅ Inserted ${inserted} supplier_searches`);
}

// ============================================
// Main Migration Function
// ============================================

async function main() {
  const startTime = Date.now();
  
  try {
    // Test Prisma connection
    console.log('🔌 Testing Prisma database connection...');
    await prisma.$connect();
    console.log('✅ Prisma database connected successfully!\n');

    // Migration order is critical due to foreign key constraints:
    // 1. users (no dependencies)
    // 2. businesses (depends on users)
    // 3. brands (no dependencies)
    // 4. warehouses (no dependencies)
    // 5. stores (depends on warehouses)
    // 6. products (depends on brands, businesses)
    // 7. product_images (depends on products)
    // 8. inventory (depends on products, warehouses, stores)
    // 9. inventory_transactions (depends on products, warehouses, users)
    // 10. orders (depends on users, businesses)
    // 11. order_items (depends on orders, products, warehouses)
    // 12. notifications (depends on users)
    // 13. password_resets (depends on users via email)
    // 14. supplier_searches (depends on users)
    
    await migrateUsers();
    await migrateBusinesses();
    await migrateBrands();
    await migrateWarehouses();
    await migrateStores();
    await migrateProducts();
    await migrateProductImages();
    await migrateInventory();
    await migrateInventoryTransactions();
    await migrateOrders();
    await migrateOrderItems();
    await migrateNotifications();
    await migratePasswordResets();
    await migrateSupplierSearches();

    const duration = ((Date.now() - startTime) / 1000).toFixed(2);
    console.log(`\n🎉 Migration completed successfully in ${duration}s!`);
    
  } catch (error) {
    console.error('\n❌ Migration failed:', error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
    await pool.end();
  }
}

// Run the migration
main();
