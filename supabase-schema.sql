-- Supabase SQL Schema for B2B Website
-- This file can be copy-pasted into the Supabase SQL Editor

-- ============================================
-- ENUM TYPES
-- ============================================

-- User roles
CREATE TYPE user_role AS ENUM ('admin', 'business', 'customer');

-- Order status
CREATE TYPE order_status AS ENUM ('pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled', 'refunded');

-- Payment status
CREATE TYPE payment_status AS ENUM ('pending', 'paid', 'failed', 'refunded');

-- Inventory status
CREATE TYPE inventory_status AS ENUM ('available', 'low_stock', 'out_of_stock', 'reserved');

-- Notification types
CREATE TYPE notification_type AS ENUM ('order', 'inventory', 'system', 'promotion');

-- Business verification status
CREATE TYPE business_status AS ENUM ('pending', 'verified', 'rejected');

-- ============================================
-- WAREHOUSE MANAGEMENT ENUM TYPES
-- ============================================

-- Location type for inventory (warehouse or store)
CREATE TYPE location_type AS ENUM ('warehouse', 'store');

-- Inventory transaction types for audit trail
CREATE TYPE transaction_type AS ENUM ('add', 'remove', 'adjust', 'transfer_in', 'transfer_out', 'return', 'damage', 'expired');

-- ============================================
-- EXTENSIONS
-- ============================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================
-- USERS TABLE
-- ============================================

CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    first_name VARCHAR(100),
    last_name VARCHAR(100),
    phone VARCHAR(20),
    role user_role DEFAULT 'customer',
    is_active BOOLEAN DEFAULT true,
    email_verified_at TIMESTAMP WITH TIME ZONE,
    last_login_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================
-- BUSINESSES TABLE (Business/Merchant Profiles)
-- ============================================

CREATE TABLE businesses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    business_name VARCHAR(255) NOT NULL,
    business_email VARCHAR(255),
    business_phone VARCHAR(20),
    tax_id VARCHAR(50),
    registration_number VARCHAR(50),
    business_type VARCHAR(100),
    website VARCHAR(255),
    description TEXT,
    logo_url VARCHAR(500),
    address_line1 VARCHAR(255),
    address_line2 VARCHAR(255),
    city VARCHAR(100),
    state VARCHAR(100),
    postal_code VARCHAR(20),
    country VARCHAR(100) DEFAULT 'US',
    status business_status DEFAULT 'pending',
    verified_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================
-- BRANDS TABLE
-- ============================================

CREATE TABLE brands (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL,
    slug VARCHAR(100) UNIQUE NOT NULL,
    description TEXT,
    logo_url VARCHAR(500),
    website VARCHAR(255),
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================
-- PRODUCTS TABLE
-- ============================================

CREATE TABLE products (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sku VARCHAR(100) UNIQUE NOT NULL,
    name VARCHAR(255) NOT NULL,
    slug VARCHAR(255) UNIQUE NOT NULL,
    description TEXT,
    short_description VARCHAR(500),
    brand_id UUID REFERENCES brands(id),
    business_id UUID REFERENCES businesses(id),
    category_id UUID, -- Could reference a categories table
    base_price DECIMAL(10, 2) NOT NULL,
    cost_price DECIMAL(10, 2),
    compare_at_price DECIMAL(10, 2),
    weight DECIMAL(8, 2),
    weight_unit VARCHAR(10) DEFAULT 'kg',
    dimensions_length DECIMAL(8, 2),
    dimensions_width DECIMAL(8, 2),
    dimensions_height DECIMAL(8, 2),
    dimensions_unit VARCHAR(10) DEFAULT 'cm',
    image_url VARCHAR(500),
    is_active BOOLEAN DEFAULT true,
    is_featured BOOLEAN DEFAULT false,
    min_order_quantity INTEGER DEFAULT 1,
    max_order_quantity INTEGER,
    lead_time_days INTEGER DEFAULT 3,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================
-- PRODUCT IMAGES TABLE
-- ============================================

-- Product Images table for multiple images per product
CREATE TABLE IF NOT EXISTS product_images (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  image_url TEXT NOT NULL,
  alt_text TEXT,
  sort_order INTEGER DEFAULT 0,
  is_primary BOOLEAN DEFAULT FALSE,
  file_size INTEGER,
  file_type TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Index for faster queries
CREATE INDEX idx_product_images_product_id ON product_images(product_id);
CREATE INDEX idx_product_images_sort_order ON product_images(product_id, sort_order);

-- ============================================
-- WAREHOUSES TABLE
-- ============================================

CREATE TABLE warehouses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL,
    code VARCHAR(20) UNIQUE NOT NULL,
    address_line1 VARCHAR(255),
    address_line2 VARCHAR(255),
    city VARCHAR(100),
    state VARCHAR(100),
    postal_code VARCHAR(20),
    country VARCHAR(100) DEFAULT 'US',
    contact_name VARCHAR(100),
    contact_phone VARCHAR(20),
    contact_email VARCHAR(255),
    is_active BOOLEAN DEFAULT true,
    is_primary BOOLEAN DEFAULT false,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================
-- STORES TABLE
-- ============================================
-- Physical retail/store locations that belong to a warehouse
-- Relationship: 1 warehouse → many stores

CREATE TABLE stores (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL,
    code VARCHAR(20) UNIQUE NOT NULL,
    warehouse_id UUID REFERENCES warehouses(id) ON DELETE CASCADE NOT NULL,
    address_line1 VARCHAR(255),
    address_line2 VARCHAR(255),
    city VARCHAR(100),
    state VARCHAR(100),
    postal_code VARCHAR(20),
    country VARCHAR(100) DEFAULT 'US',
    contact_name VARCHAR(100),
    contact_phone VARCHAR(20),
    contact_email VARCHAR(255),
    operating_hours JSONB,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================
-- INVENTORY TABLE
-- ============================================
-- Updated to support both warehouse and store locations
-- Relationship: 1 product → many inventory records (one per location)
-- Constraint: unique (product_id, location_type, warehouse_id, store_id)

CREATE TABLE inventory (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id UUID REFERENCES products(id) ON DELETE CASCADE NOT NULL,
    location_type location_type NOT NULL DEFAULT 'warehouse',
    warehouse_id UUID REFERENCES warehouses(id) ON DELETE CASCADE,
    store_id UUID REFERENCES stores(id) ON DELETE CASCADE,
    quantity_available INTEGER DEFAULT 0,
    quantity_reserved INTEGER DEFAULT 0,
    quantity_on_hand INTEGER GENERATED ALWAYS AS (quantity_available + quantity_reserved) STORED,
    reorder_level INTEGER DEFAULT 10,
    reorder_quantity INTEGER DEFAULT 50,
    min_quantity INTEGER DEFAULT 0,
    status inventory_status GENERATED ALWAYS AS (
        CASE
            WHEN quantity_available = 0 THEN 'out_of_stock'::inventory_status
            WHEN quantity_available <= reorder_level THEN 'low_stock'::inventory_status
            ELSE 'available'::inventory_status
        END
    ) STORED,
    last_restocked_at TIMESTAMP WITH TIME ZONE,
    last_updated TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    CONSTRAINT inventory_location_check CHECK (
        (location_type = 'warehouse' AND warehouse_id IS NOT NULL AND store_id IS NULL)
        OR
        (location_type = 'store' AND store_id IS NOT NULL AND warehouse_id IS NULL)
    ),
    CONSTRAINT inventory_location_unique UNIQUE (product_id, location_type, warehouse_id, store_id)
);

-- ============================================
-- INVENTORY TRANSACTIONS TABLE
-- ============================================
-- Audit trail for tracking all inventory movements and changes
-- Relationship: 1 product → many inventory transactions

CREATE TABLE inventory_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id UUID REFERENCES products(id) ON DELETE CASCADE NOT NULL,
    location_type location_type NOT NULL,
    location_id UUID NOT NULL,
    transaction_type transaction_type NOT NULL,
    quantity_change INTEGER NOT NULL,
    previous_quantity INTEGER NOT NULL,
    new_quantity INTEGER NOT NULL,
    reference_id UUID,
    reference_type VARCHAR(50),
    notes TEXT,
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================
-- ORDERS TABLE
-- ============================================

CREATE TABLE orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_number VARCHAR(50) UNIQUE NOT NULL,
    user_id UUID REFERENCES users(id),
    business_id UUID REFERENCES businesses(id),
    customer_name VARCHAR(255),
    customer_email VARCHAR(255),
    customer_phone VARCHAR(20),
    customer_address TEXT,
    status order_status DEFAULT 'pending',
    payment_status payment_status DEFAULT 'pending',
    subtotal DECIMAL(10, 2) NOT NULL,
    tax_amount DECIMAL(10, 2) DEFAULT 0,
    shipping_amount DECIMAL(10, 2) DEFAULT 0,
    discount_amount DECIMAL(10, 2) DEFAULT 0,
    total_amount DECIMAL(10, 2) NOT NULL,
    shipping_address_line1 VARCHAR(255),
    shipping_address_line2 VARCHAR(255),
    shipping_city VARCHAR(100),
    shipping_state VARCHAR(100),
    shipping_postal_code VARCHAR(20),
    shipping_country VARCHAR(100),
    shipping_method VARCHAR(100),
    tracking_number VARCHAR(100),
    notes TEXT,
    ordered_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    confirmed_at TIMESTAMP WITH TIME ZONE,
    shipped_at TIMESTAMP WITH TIME ZONE,
    delivered_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================
-- ORDER ITEMS TABLE
-- ============================================

CREATE TABLE order_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id UUID REFERENCES orders(id) ON DELETE CASCADE,
    product_id UUID REFERENCES products(id),
    product_name VARCHAR(255),
    warehouse_id UUID REFERENCES warehouses(id),
    quantity INTEGER NOT NULL,
    unit_price DECIMAL(10, 2) NOT NULL,
    subtotal DECIMAL(10, 2) NOT NULL,
    discount_amount DECIMAL(10, 2) DEFAULT 0,
    tax_amount DECIMAL(10, 2) DEFAULT 0,
    total_amount DECIMAL(10, 2) NOT NULL,
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================
-- NOTIFICATIONS TABLE
-- ============================================

CREATE TABLE notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    type notification_type NOT NULL,
    title VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    data JSONB,
    is_read BOOLEAN DEFAULT false,
    read_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================
-- PASSWORD RESETS TABLE
-- ============================================

CREATE TABLE password_resets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) NOT NULL,
    token VARCHAR(255) NOT NULL,
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    used_at TIMESTAMP WITH TIME ZONE,
    UNIQUE(email, token)
);

-- ============================================
-- SUPPLIER SEARCHES TABLE (AI Search History)
-- ============================================

CREATE TABLE supplier_searches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    search_query TEXT NOT NULL,
    filters JSONB,
    results_count INTEGER,
    session_id VARCHAR(100),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================
-- INDEXES
-- ============================================

-- Users indexes
CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_role ON users(role);
CREATE INDEX idx_users_is_active ON users(is_active);

-- Businesses indexes
CREATE INDEX idx_businesses_user_id ON businesses(user_id);
CREATE INDEX idx_businesses_status ON businesses(status);
CREATE INDEX idx_businesses_business_name ON businesses(business_name);

-- Brands indexes
CREATE INDEX idx_brands_slug ON brands(slug);
CREATE INDEX idx_brands_is_active ON brands(is_active);

-- Products indexes
CREATE INDEX idx_products_sku ON products(sku);
CREATE INDEX idx_products_slug ON products(slug);
CREATE INDEX idx_products_brand_id ON products(brand_id);
CREATE INDEX idx_products_business_id ON products(business_id);
CREATE INDEX idx_products_is_active ON products(is_active);
CREATE INDEX idx_products_base_price ON products(base_price);

-- Warehouses indexes
CREATE INDEX idx_warehouses_code ON warehouses(code);
CREATE INDEX idx_warehouses_is_active ON warehouses(is_active);

-- Stores indexes
CREATE INDEX idx_stores_warehouse_id ON stores(warehouse_id);
CREATE INDEX idx_stores_code ON stores(code);
CREATE INDEX idx_stores_is_active ON stores(is_active);
CREATE INDEX idx_stores_city ON stores(city);

-- Inventory indexes (updated for multi-location support)
CREATE INDEX idx_inventory_product_id ON inventory(product_id);
CREATE INDEX idx_inventory_warehouse_id ON inventory(warehouse_id);
CREATE INDEX idx_inventory_store_id ON inventory(store_id);
CREATE INDEX idx_inventory_location_type ON inventory(location_type);
CREATE INDEX idx_inventory_status ON inventory(status);
CREATE INDEX idx_inventory_product_location ON inventory(product_id, location_type, warehouse_id, store_id);

-- Inventory transactions indexes
CREATE INDEX idx_inv_trans_product_id ON inventory_transactions(product_id);
CREATE INDEX idx_inv_trans_location ON inventory_transactions(location_type, location_id);
CREATE INDEX idx_inv_trans_created_at ON inventory_transactions(created_at);
CREATE INDEX idx_inv_trans_type ON inventory_transactions(transaction_type);
CREATE INDEX idx_inv_trans_reference ON inventory_transactions(reference_id, reference_type);
CREATE INDEX idx_inv_trans_created_by ON inventory_transactions(created_by);

-- Orders indexes
CREATE INDEX idx_orders_order_number ON orders(order_number);
CREATE INDEX idx_orders_user_id ON orders(user_id);
CREATE INDEX idx_orders_business_id ON orders(business_id);
CREATE INDEX idx_orders_status ON orders(status);
CREATE INDEX idx_orders_payment_status ON orders(payment_status);
CREATE INDEX idx_orders_created_at ON orders(created_at);

-- Order items indexes
CREATE INDEX idx_order_items_order_id ON order_items(order_id);
CREATE INDEX idx_order_items_product_id ON order_items(product_id);

-- Notifications indexes
CREATE INDEX idx_notifications_user_id ON notifications(user_id);
CREATE INDEX idx_notifications_is_read ON notifications(is_read);
CREATE INDEX idx_notifications_created_at ON notifications(created_at);

-- Password resets indexes
CREATE INDEX idx_password_resets_email ON password_resets(email);
CREATE INDEX idx_password_resets_token ON password_resets(token);

-- Supplier searches indexes
CREATE INDEX idx_supplier_searches_user_id ON supplier_searches(user_id);
CREATE INDEX idx_supplier_searches_created_at ON supplier_searches(created_at);

-- ============================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================

-- Enable RLS on all tables
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE businesses ENABLE ROW LEVEL SECURITY;
ALTER TABLE brands ENABLE ROW LEVEL SECURITY;
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE warehouses ENABLE ROW LEVEL SECURITY;
ALTER TABLE stores ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE password_resets ENABLE ROW LEVEL SECURITY;
ALTER TABLE supplier_searches ENABLE ROW LEVEL SECURITY;

-- ============================================
-- USERS RLS POLICIES
-- ============================================

-- Users can view their own data
CREATE POLICY "Users can view own data" ON users
    FOR SELECT USING (auth.uid() = id);

-- Users can update their own data
CREATE POLICY "Users can update own data" ON users
    FOR UPDATE USING (auth.uid() = id);

-- Admins can view all users
CREATE POLICY "Admins can view all users" ON users
    FOR SELECT USING (
        EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
    );

-- Admins can update all users
CREATE POLICY "Admins can update all users" ON users
    FOR UPDATE USING (
        EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
    );

-- ============================================
-- BUSINESSES RLS POLICIES
-- ============================================

-- Businesses can view own data
CREATE POLICY "Businesses can view own data" ON businesses
    FOR SELECT USING (user_id = auth.uid());

-- Businesses can update own data
CREATE POLICY "Businesses can update own data" ON businesses
    FOR UPDATE USING (user_id = auth.uid());

-- Admins can view all businesses
CREATE POLICY "Admins can view all businesses" ON businesses
    FOR SELECT USING (
        EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
    );

-- Admins can update all businesses
CREATE POLICY "Admins can update all businesses" ON businesses
    FOR UPDATE USING (
        EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
    );

-- ============================================
-- BRANDS RLS POLICIES
-- ============================================

-- Everyone can view active brands
CREATE POLICY "Everyone can view active brands" ON brands
    FOR SELECT USING (is_active = true);

-- Admins can manage brands
CREATE POLICY "Admins can manage brands" ON brands
    FOR ALL USING (
        EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
    );

-- ============================================
-- PRODUCTS RLS POLICIES
-- ============================================

-- Everyone can view active products
CREATE POLICY "Everyone can view active products" ON products
    FOR SELECT USING (is_active = true);

-- Businesses can manage their own products
CREATE POLICY "Businesses can manage own products" ON products
    FOR ALL USING (
        business_id IN (SELECT id FROM businesses WHERE user_id = auth.uid())
        OR EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
    );

-- ============================================
-- PRODUCT IMAGES RLS POLICIES
-- ============================================

-- Enable RLS on product_images
ALTER TABLE product_images ENABLE ROW LEVEL SECURITY;

-- Everyone can view product images
CREATE POLICY "Users can view product images"
  ON product_images FOR SELECT
  USING (true);

-- Business owners can insert product images for their products
CREATE POLICY "Business owners can insert product images"
  ON product_images FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM products
      WHERE products.id = product_images.product_id
      AND (
        products.business_id IN (SELECT id FROM businesses WHERE user_id = auth.uid())
        OR EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
      )
    )
  );

-- Business owners can update product images for their products
CREATE POLICY "Business owners can update product images"
  ON product_images FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM products
      WHERE products.id = product_images.product_id
      AND (
        products.business_id IN (SELECT id FROM businesses WHERE user_id = auth.uid())
        OR EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
      )
    )
  );

-- Business owners can delete product images for their products
CREATE POLICY "Business owners can delete product images"
  ON product_images FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM products
      WHERE products.id = product_images.product_id
      AND (
        products.business_id IN (SELECT id FROM businesses WHERE user_id = auth.uid())
        OR EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
      )
    )
  );

-- ============================================
-- WAREHOUSES RLS POLICIES
-- ============================================

-- Everyone can view active warehouses
CREATE POLICY "Everyone can view active warehouses" ON warehouses
    FOR SELECT USING (is_active = true);

-- Admins can manage warehouses
CREATE POLICY "Admins can manage warehouses" ON warehouses
    FOR ALL USING (
        EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
    );

-- ============================================
-- STORES RLS POLICIES
-- ============================================

-- Everyone can view active stores
CREATE POLICY "Everyone can view active stores" ON stores
    FOR SELECT USING (is_active = true);

-- Admins can manage stores
CREATE POLICY "Admins can manage stores" ON stores
    FOR ALL USING (
        EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
    );

-- ============================================
-- INVENTORY RLS POLICIES
-- ============================================

-- Everyone can view inventory
CREATE POLICY "Everyone can view inventory" ON inventory
    FOR SELECT USING (true);

-- Businesses can manage inventory for their products
CREATE POLICY "Businesses can manage own inventory" ON inventory
    FOR ALL USING (
        product_id IN (
            SELECT id FROM products WHERE business_id IN (
                SELECT id FROM businesses WHERE user_id = auth.uid()
            )
        )
        OR EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
    );

-- ============================================
-- INVENTORY TRANSACTIONS RLS POLICIES
-- ============================================

-- Admins can view all inventory transactions
CREATE POLICY "Admins can view all inventory transactions" ON inventory_transactions
    FOR SELECT USING (
        EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
    );

-- Businesses can view inventory transactions for their products
CREATE POLICY "Businesses can view own inventory transactions" ON inventory_transactions
    FOR SELECT USING (
        product_id IN (
            SELECT id FROM products WHERE business_id IN (
                SELECT id FROM businesses WHERE user_id = auth.uid()
            )
        )
        OR EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
    );

-- Admins can manage inventory transactions
CREATE POLICY "Admins can manage inventory transactions" ON inventory_transactions
    FOR ALL USING (
        EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
    );

-- ============================================
-- ORDERS RLS POLICIES
-- ============================================

-- Users can view their own orders
CREATE POLICY "Users can view own orders" ON orders
    FOR SELECT USING (user_id = auth.uid());

-- Businesses can view orders for their products
CREATE POLICY "Businesses can view own orders" ON orders
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM order_items oi
            JOIN products p ON oi.product_id = p.id
            WHERE p.business_id IN (SELECT id FROM businesses WHERE user_id = auth.uid())
            AND oi.order_id = orders.id
        )
        OR EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
    );

-- Users can create orders
CREATE POLICY "Users can create orders" ON orders
    FOR INSERT WITH CHECK (user_id = auth.uid());

-- Users can update their own orders (limited)
CREATE POLICY "Users can update own orders" ON orders
    FOR UPDATE USING (
        user_id = auth.uid()
        AND status IN ('pending', 'confirmed')
    );

-- ============================================
-- ORDER ITEMS RLS POLICIES
-- ============================================

-- Everyone can view order items (for their orders)
CREATE POLICY "Users can view own order items" ON order_items
    FOR SELECT USING (
        order_id IN (SELECT id FROM orders WHERE user_id = auth.uid())
        OR EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
    );

-- ============================================
-- NOTIFICATIONS RLS POLICIES
-- ============================================

-- Users can view their own notifications
CREATE POLICY "Users can view own notifications" ON notifications
    FOR SELECT USING (user_id = auth.uid());

-- Users can update their own notifications
CREATE POLICY "Users can update own notifications" ON notifications
    FOR UPDATE USING (user_id = auth.uid());

-- ============================================
-- PASSWORD RESETS RLS POLICIES
-- ============================================

-- Password resets are handled by auth, limited access
CREATE POLICY "Anyone can create password reset token" ON password_resets
    FOR INSERT WITH CHECK (true);

CREATE POLICY "Users can use password reset token" ON password_resets
    FOR UPDATE USING (true);

-- ============================================
-- SUPPLIER SEARCHES RLS POLICIES
-- ============================================

-- Users can manage their own searches
CREATE POLICY "Users can manage own searches" ON supplier_searches
    FOR ALL USING (user_id = auth.uid());

-- ============================================
-- SAMPLE DATA - BRANDS
-- ============================================

INSERT INTO brands (name, slug, description, website, is_active) VALUES
('TechPro', 'techpro', 'Professional electronics and technology solutions', 'https://techpro.example.com', true),
('GreenEarth', 'greenearth', 'Eco-friendly and sustainable products', 'https://greenearth.example.com', true),
('IndustrialMax', 'industrialmax', 'Heavy-duty industrial equipment', 'https://industrialmax.example.com', true),
('OfficeEssentials', 'officeessentials', 'Quality office supplies and furniture', 'https://officeessentials.example.com', true),
('AutoParts Pro', 'autoparts-pro', 'Automotive parts and accessories', 'https://autopartspro.example.com', true),
('BuildRight', 'buildright', 'Construction materials and tools', 'https://buildright.example.com', true),
('MedSupply', 'medsupply', 'Medical and healthcare supplies', 'https://medsupply.example.com', true),
('FoodService Pro', 'foodservice-pro', 'Commercial kitchen equipment', 'https://foodservicepro.example.com', true);

-- ============================================
-- SAMPLE DATA - WAREHOUSES
-- ============================================

INSERT INTO warehouses (name, code, address_line1, city, state, postal_code, country, contact_name, contact_phone, contact_email, is_active, is_primary) VALUES
('Main Distribution Center', 'MDC-001', '1234 Industrial Blvd', 'Los Angeles', 'CA', '90001', 'US', 'John Smith', '+1-555-0100', 'mdc001@example.com', true, true),
('East Coast Hub', 'ECH-001', '5678 Commerce Way', 'New York', 'NY', '10001', 'US', 'Jane Doe', '+1-555-0101', 'ech001@example.com', true, false),
('Central Distribution', 'CDC-001', '9012 Central Ave', 'Chicago', 'IL', '60601', 'US', 'Mike Johnson', '+1-555-0102', 'cdc001@example.com', true, false),
('South Regional', 'SRC-001', '3456 Southern Dr', 'Houston', 'TX', '77001', 'US', 'Sarah Wilson', '+1-555-0103', 'src001@example.com', true, false),
('Pacific Northwest', 'PNW-001', '7890 Pacific Hwy', 'Seattle', 'WA', '98101', 'US', 'Tom Brown', '+1-555-0104', 'pnw001@example.com', true, false),
('Mag.Qendrore', 'MAG-001', 'Rruga Kombinat', 'Tirana', 'Albania', '1001', 'AL', 'Admin User', '+355-68-000-0001', 'mag.qendrore@example.com', true, true);

-- ============================================
-- SAMPLE DATA - STORES
-- ============================================
-- Physical retail stores linked to the central warehouse

INSERT INTO stores (name, code, warehouse_id, address_line1, city, state, postal_code, country, contact_name, contact_phone, contact_email, operating_hours, is_active)
SELECT 'Nishtulla', 'STO-001', id, 'Rruga e Kavajës', 'Tirana', 'Albania', '1002', 'AL', 'Store Manager', '+355-68-000-0002', 'nishtulla@example.com', '{"monday": "08:00-20:00", "tuesday": "08:00-20:00", "wednesday": "08:00-20:00", "thursday": "08:00-20:00", "friday": "08:00-20:00", "saturday": "09:00-18:00", "sunday": "09:00-14:00"}', true
FROM warehouses WHERE code = 'MAG-001';

INSERT INTO stores (name, code, warehouse_id, address_line1, city, state, postal_code, country, contact_name, contact_phone, contact_email, operating_hours, is_active)
SELECT 'Plazhi', 'STO-002', id, 'Rruga Dritan Hoxha', 'Durrës', 'Albania', '2001', 'AL', 'Store Manager', '+355-68-000-0003', 'plazhi@example.com', '{"monday": "09:00-21:00", "tuesday": "09:00-21:00", "wednesday": "09:00-21:00", "thursday": "09:00-21:00", "friday": "09:00-21:00", "saturday": "09:00-22:00", "sunday": "10:00-20:00"}', true
FROM warehouses WHERE code = 'MAG-001';

INSERT INTO stores (name, code, warehouse_id, address_line1, city, state, postal_code, country, contact_name, contact_phone, contact_email, operating_hours, is_active)
SELECT 'Pika 3', 'STO-003', id, 'Rruga Ismail Qemali', 'Tirana', 'Albania', '1003', 'AL', 'Store Manager', '+355-68-000-0004', 'pika3@example.com', '{"monday": "08:00-22:00", "tuesday": "08:00-22:00", "wednesday": "08:00-22:00", "thursday": "08:00-22:00", "friday": "08:00-22:00", "saturday": "09:00-22:00", "sunday": "10:00-20:00"}', true
FROM warehouses WHERE code = 'MAG-001';

-- ============================================
-- FUNCTIONS
-- ============================================

-- Function to update updated_at timestamp automatically
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$ language 'plpgsql';

-- Function to automatically log inventory transactions
CREATE OR REPLACE FUNCTION log_inventory_transaction()
RETURNS TRIGGER AS $
BEGIN
    INSERT INTO inventory_transactions (
        product_id,
        location_type,
        location_id,
        transaction_type,
        quantity_change,
        previous_quantity,
        new_quantity,
        reference_id,
        reference_type,
        notes,
        created_by
    ) VALUES (
        NEW.product_id,
        NEW.location_type,
        COALESCE(NEW.warehouse_id, NEW.store_id),
        'adjust',
        NEW.quantity_available - OLD.quantity_available,
        OLD.quantity_available,
        NEW.quantity_available,
        NULL,
        NULL,
        'Auto-logged from inventory update',
        auth.uid()
    );
    RETURN NEW;
END;
$ language 'plpgsql';

-- Trigger to auto-log inventory transactions
CREATE TRIGGER log_inventory_changes AFTER UPDATE ON inventory
    FOR EACH ROW EXECUTE FUNCTION log_inventory_transaction();

-- Triggers for updated_at
CREATE TRIGGER update_users_updated_at BEFORE UPDATE ON users
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_businesses_updated_at BEFORE UPDATE ON businesses
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_brands_updated_at BEFORE UPDATE ON brands
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_products_updated_at BEFORE UPDATE ON products
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_product_images_updated_at BEFORE UPDATE ON product_images
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_warehouses_updated_at BEFORE UPDATE ON warehouses
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_stores_updated_at BEFORE UPDATE ON stores
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_inventory_updated_at BEFORE UPDATE ON inventory
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_orders_updated_at BEFORE UPDATE ON orders
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Function to generate order number
CREATE OR REPLACE FUNCTION generate_order_number()
RETURNS TRIGGER AS $$
BEGIN
    NEW.order_number := 'ORD-' || TO_CHAR(NOW(), 'YYYYMMDD') || '-' || LPAD(FLOOR(RANDOM() * 10000)::TEXT, 4, '0');
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Trigger for order number generation
CREATE TRIGGER generate_order_number_trigger BEFORE INSERT ON orders
    FOR EACH ROW EXECUTE FUNCTION generate_order_number();

-- ============================================
-- STORAGE SETUP - IMPORTANT: CREATE BUCKET FIRST
-- ============================================
-- 
-- BEFORE running the policies below, you MUST create the 'products' bucket:
-- 1. Go to Supabase Dashboard → Storage
-- 2. Click "New Bucket"
-- 3. Bucket name: 'products' (must be exactly 'products')
-- 4. Check "Make bucket public"
-- 5. Click "Create bucket"
-- 
-- The bucket must be created manually - storage buckets cannot be created via SQL.
-- After creating the bucket, run the policies below to control access.
--
-- IMPORTANT: Storage buckets use separate RLS from database tables.
-- The policies below apply to storage.objects, not to the product_images table.
--
-- ============================================
-- STORAGE POLICIES FOR PRODUCT IMAGES
-- ============================================
-- Note: These policies require the 'products' bucket to already exist.
-- If the bucket doesn't exist, image uploads will fail with "Bucket not found".
-- 
-- See setup instructions above for bucket creation steps.

-- Allow public read access to product images (for catalog display)
CREATE POLICY "Public can view product images"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'products');

-- Allow authenticated users to upload product images
CREATE POLICY "Authenticated users can upload product images"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'products' AND auth.role() = 'authenticated');

-- Allow authenticated users to update product images
CREATE POLICY "Authenticated users can update product images"
  ON storage.objects FOR UPDATE
  USING (bucket_id = 'products' AND auth.role() = 'authenticated');

-- Allow authenticated users to delete product images
CREATE POLICY "Authenticated users can delete product images"
  ON storage.objects FOR DELETE
  USING (bucket_id = 'products' AND auth.role() = 'authenticated');

-- ============================================
-- COMPLETED
-- ============================================

-- Schema creation complete!
-- All tables, indexes, RLS policies, and sample data have been created.
