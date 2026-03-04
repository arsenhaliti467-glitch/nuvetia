# Warehouse and Store Management System - Database Schema Plan

## Executive Summary

This document outlines the comprehensive database schema design for a B2B e-commerce warehouse and store management system. The schema extends the existing Supabase database with new tables for stores, enhanced inventory tracking, and inventory transaction auditing.

## Current State Analysis

### Existing Schema Components (Verified)
- ✅ `users` - User authentication and profiles
- ✅ `businesses` - Business/merchant profiles
- ✅ `brands` - Brand management
- ✅ `products` - Product catalog
- ✅ `warehouses` - Warehouse locations (5 existing)
- ✅ `inventory` - Inventory per warehouse
- ✅ `orders` - Order management
- ✅ `order_items` - Order line items
- ✅ `notifications` - User notifications
- ✅ Indexes and RLS policies

### Gap Analysis
- ❌ `stores` table - **MISSING**
- ❌ Multi-location inventory support - **NEEDS ENHANCEMENT**
- ❌ Inventory audit trail - **MISSING**

---

## Proposed Schema Design

### 1. New Enum Types

```sql
-- Location type for inventory (warehouse or store)
CREATE TYPE location_type AS ENUM ('warehouse', 'store');

-- Inventory transaction types for audit trail
CREATE TYPE transaction_type AS ENUM ('add', 'remove', 'adjust', 'transfer_in', 'transfer_out', 'return', 'damage', 'expired');
```

### 2. Stores Table

**Purpose:** Physical retail/store locations that belong to a warehouse

```sql
CREATE TABLE stores (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL,
    code VARCHAR(20) UNIQUE NOT NULL,
    warehouse_id UUID REFERENCES warehouses(id) ON DELETE CASCADE,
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
```

**Relationships:**
- Many-to-One with `warehouses` (1 warehouse → many stores)
- One-to-Many with `inventory` (1 store → many inventory records)

### 3. Enhanced Inventory Table

**Approach:** Modify existing `inventory` table to support both warehouse and store locations

```sql
-- Drop existing unique constraint and add new columns
ALTER TABLE inventory
    DROP CONSTRAINT IF EXISTS inventory_product_id_warehouse_id_key,
    ADD COLUMN IF NOT EXISTS location_type location_type NOT NULL DEFAULT 'warehouse',
    ADD COLUMN IF NOT EXISTS store_id UUID REFERENCES stores(id) ON DELETE CASCADE,
    ADD CONSTRAINT inventory_location_unique UNIQUE (product_id, warehouse_id, store_id, location_type);

-- Update the unique constraint to handle NULL values properly
DROP INDEX IF EXISTS idx_inventory_product_warehouse;
CREATE UNIQUE INDEX idx_inventory_product_location 
ON inventory(product_id, location_type, COALESCE(warehouse_id, '00000000-0000-0000-0000-000000000000'::UUID), COALESCE(store_id, '00000000-0000-0000-0000-000000000000'::UUID));
```

**Constraints:**
- Check constraint: `location_type = 'warehouse' AND warehouse_id IS NOT NULL AND store_id IS NULL`
- Check constraint: `location_type = 'store' AND store_id IS NOT NULL AND warehouse_id IS NULL`

### 4. Inventory Transactions Table (NEW)

**Purpose:** Audit trail for all inventory movements and changes

```sql
CREATE TABLE inventory_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id UUID REFERENCES products(id) ON DELETE CASCADE NOT NULL,
    location_type location_type NOT NULL,
    warehouse_id UUID REFERENCES warehouses(id) ON DELETE CASCADE,
    store_id UUID REFERENCES stores(id) ON DELETE CASCADE,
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
```

**Indexes:**
- `idx_inv_trans_product_id` - Product lookup
- `idx_inv_trans_location` - Location and type lookup
- `idx_inv_trans_created_at` - Date range queries
- `idx_inv_trans_type` - Transaction type filtering
- `idx_inv_trans_reference` - Reference document lookup

---

## Sample Data Requirements

### Warehouse: Mag.Qendrore (Central Warehouse)
```sql
INSERT INTO warehouses (name, code, address_line1, city, state, postal_code, country, contact_name, contact_phone, contact_email, is_active, is_primary)
VALUES ('Mag.Qendrore', 'MAG-001', 'Rruga Kombinat', 'Tirana', 'Albania', '1001', 'AL', 'Admin User', '+355-68-000-0001', 'mag.qendrore@example.com', true, true);
```

### Stores: Nishtulla and Plazhi
```sql
-- Nishtulla Store
INSERT INTO stores (name, code, warehouse_id, address_line1, city, state, postal_code, country, contact_name, contact_phone, contact_email, is_active)
SELECT 'Nishtulla', 'STO-001', id, 'Rruga e Kavajës', 'Tirana', 'Albania', '1002', 'AL', 'Store Manager', '+355-68-000-0002', 'nishtulla@example.com', true
FROM warehouses WHERE code = 'MAG-001';

-- Plazhi Store  
INSERT INTO stores (name, code, warehouse_id, address_line1, city, state, postal_code, country, contact_name, contact_phone, contact_email, is_active)
SELECT 'Plazhi', 'STO-002', id, 'Rruga Dritan Hoxha', 'Durrës', 'Albania', '2001', 'AL', 'Store Manager', '+355-68-000-0003', 'plazhi@example.com', true
FROM warehouses WHERE code = 'MAG-001';
```

---

## Relationship Diagram

```mermaid
erDiagram
    WAREHOUSES ||--o{ STORES : "contains"
    WAREHOUSES ||--o{ INVENTORY : "stores"
    STORES ||--o{ INVENTORY : "stores"
    PRODUCTS ||--o{ INVENTORY : "tracked_at"
    PRODUCTS ||--o{ INVENTORY_TRANSACTIONS : "has_movements"
    INVENTORY ||--o{ INVENTORY_TRANSACTIONS : "logs"
    
    WAREHOUSES {
        uuid id PK
        string name
        string code UK
        boolean is_active
        timestamp created_at
        timestamp updated_at
    }
    
    STORES {
        uuid id PK
        string name
        string code UK
        uuid warehouse_id FK
        boolean is_active
        timestamp created_at
        timestamp updated_at
    }
    
    PRODUCTS {
        uuid id PK
        string sku UK
        string name
        decimal price
        boolean is_active
        timestamp created_at
        timestamp updated_at
    }
    
    INVENTORY {
        uuid id PK
        uuid product_id FK
        uuid warehouse_id FK
        uuid store_id FK
        location_type location_type
        integer quantity_available
        integer quantity_reserved
        integer reorder_level
        timestamp last_restocked_at
    }
    
    INVENTORY_TRANSACTIONS {
        uuid id PK
        uuid product_id FK
        location_type location_type
        uuid warehouse_id FK
        uuid store_id FK
        transaction_type transaction_type
        integer quantity_change
        integer previous_quantity
        integer new_quantity
        uuid reference_id
        text notes
        uuid created_by FK
        timestamp created_at
    }
```

---

## Data Integrity Considerations

### Foreign Key Constraints
1. **stores.warehouse_id** → warehouses.id (ON DELETE CASCADE)
2. **inventory.warehouse_id** → warehouses.id (ON DELETE CASCADE)
3. **inventory.store_id** → stores.id (ON DELETE CASCADE)
4. **inventory.product_id** → products.id (ON DELETE CASCADE)
5. **inventory_transactions.product_id** → products.id (ON DELETE CASCADE)
6. **inventory_transactions.created_by** → users.id (ON DELETE SET NULL)

### Unique Constraints
1. **inventory** - `UNIQUE(product_id, warehouse_id, store_id, location_type)`
2. **stores** - `UNIQUE(code)`
3. **warehouses** - `UNIQUE(code)` (existing)

### Check Constraints
1. **inventory** - Ensure either warehouse_id OR store_id is NULL based on location_type
2. **inventory_transactions** - Ensure location consistency

### Cascade Behaviors
- Deleting a **warehouse** → CASCADE deletes stores and their inventory
- Deleting a **store** → CASCADE deletes inventory records
- Deleting a **product** → CASCADE deletes inventory and transactions

---

## Performance Considerations

### Indexes Required
1. **stores**:
   - `idx_stores_warehouse_id` - FK lookup
   - `idx_stores_code` - Unique lookup
   - `idx_stores_is_active` - Filtering

2. **inventory** (additional):
   - `idx_inventory_location_type` - Type filtering
   - `idx_inventory_warehouse_store` - Combined location lookup
   - `idx_inventory_status` - Stock status queries

3. **inventory_transactions**:
   - `idx_inv_trans_product_id` - Product history
   - `idx_inv_trans_created_at` - Date range
   - `idx_inv_trans_type` - Type filtering
   - `idx_inv_trans_reference` - Reference linking

### Query Optimization Patterns
- Composite indexes for common query patterns
- Covering indexes for frequently accessed columns
- Partial indexes for active record filtering

---

## Implementation Phases

### Phase 1: Foundation
- [ ] Create enum types (location_type, transaction_type)
- [ ] Create stores table
- [ ] Add sample stores data
- [ ] Create stores indexes

### Phase 2: Inventory Enhancement
- [ ] Alter inventory table for multi-location support
- [ ] Add location_type column
- [ ] Add store_id FK column
- [ ] Update unique constraints
- [ ] Add new indexes

### Phase 3: Audit Trail
- [ ] Create inventory_transactions table
- [ ] Add indexes
- [ ] Create trigger function for auto-logging

### Phase 4: Integration
- [ ] Update RLS policies for stores
- [ ] Update RLS policies for transactions
- [ ] Create sample product inventory records
- [ ] Test cascade delete behaviors

---

## Migration Strategy

### Safe Migration Steps
1. Create new enum types
2. Create stores table
3. Add stores sample data
4. Alter inventory table (ADD COLUMN only, no data migration)
5. Create inventory_transactions table
6. Add new indexes
7. Update RLS policies
8. Create triggers for auto-logging

### Rollback Plan
- All DDL operations are reversible
- Keep original inventory structure as reference
- Use migration files for version control

---

## Next Steps

1. **Review and Approval** - Confirm schema meets all requirements
2. **Code Mode** - Implement schema changes in supabase-schema.sql
3. **Testing** - Validate relationships and constraints
4. **Documentation** - Update API documentation with new endpoints
5. **Integration** - Update frontend inventory management UI
