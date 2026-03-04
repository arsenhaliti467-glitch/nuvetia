# Warehouse and Store Identifier Regeneration Plan

## Executive Summary

This document outlines the analysis and detailed plan for regenerating the `code` column values for Warehouses and Stores. The codes will be regenerated sequentially starting from 1, using a new format (WH-001, WH-002 for warehouses; ST-001, ST-002 for stores).

---

## Current State Analysis

### Identifier Structure

#### Warehouses Table
| Column | Type | Purpose |
|--------|------|---------|
| `id` | UUID | Primary key, used for all foreign key relationships |
| `code` | VARCHAR(20) UNIQUE | Human-readable identifier for display and imports |

**Current Warehouse Codes:**
| Name | Current Code |
|------|--------------|
| Main Distribution Center | MDC-001 |
| East Coast Hub | ECH-001 |
| Central Distribution | CDC-001 |
| South Regional | SRC-001 |
| Pacific Northwest | PNW-001 |
| Mag.Qendrore | MAG-001 |

#### Stores Table
| Column | Type | Purpose |
|--------|------|---------|
| `id` | UUID | Primary key, used for all foreign key relationships |
| `code` | VARCHAR(20) UNIQUE | Human-readable identifier for display and imports |
| `warehouse_id` | UUID FK | References warehouses.id |

**Current Store Codes:**
| Name | Current Code | Parent Warehouse |
|------|--------------|------------------|
| Nishtulla | STO-001 | Mag.Qendrore |
| Plazhi | STO-002 | Mag.Qendrore |
| Pika 3 | STO-003 | Mag.Qendrore |

---

## Foreign Key Relationship Analysis

### Relationships Using UUID `id` (NOT affected by code changes)

```mermaid
erDiagram
    WAREHOUSES ||--o{ STORES : warehouse_id
    WAREHOUSES ||--o{ INVENTORY : warehouse_id
    STORES ||--o{ INVENTORY : store_id
    WAREHOUSES ||--o{ ORDER_ITEMS : warehouse_id
    INVENTORY_TRANSACTIONS ||--o{ LOCATION : location_id
    
    WAREHOUSES {
        uuid id PK
        string code UK
        string name
    }
    
    STORES {
        uuid id PK
        string code UK
        uuid warehouse_id FK
    }
    
    INVENTORY {
        uuid id PK
        uuid warehouse_id FK
        uuid store_id FK
    }
```

### Key Finding: No Foreign Keys Reference `code`

The `code` column is **NOT used as a foreign key** in any relationship. All foreign key relationships use the UUID `id` column. This means:

- ✅ Changing codes will NOT break database integrity
- ✅ No cascading updates needed for related tables
- ✅ Safe to update codes directly

---

## Application Code Impact Analysis

### Files Referencing Warehouse/Store Codes

#### 1. [`lib/products.ts`](lib/products.ts)

**Bulk Import Functions (Lines 1840-1843, 1966-1978, 2161-2237):**

```typescript
// BulkImportProduct interface uses codes as keys
warehouse_qty?: { [warehouseCode: string]: number };
store_qty?: { [storeCode: string]: number };

// Code matching in bulk import
const warehouse = warehouses.find(w => w.code === warehouseCode || w.name === warehouseCode);
const store = stores.find(s => s.code === storeCode || s.name === storeCode);
```

**Impact:** CSV import column headers use warehouse/store codes. After regeneration, users must use new codes in CSV files.

#### 2. [`pages/AdminMerchants.tsx`](pages/AdminMerchants.tsx:520)

**Display Code in UI:**

```typescript
<td className="...">{store.code}</td>
```

**Impact:** UI will automatically display new codes after database update. No code changes needed.

---

## Proposed New Code Format

### Warehouses
| New Code | Description |
|----------|-------------|
| WH-001 | First warehouse |
| WH-002 | Second warehouse |
| ... | Sequential numbering |

### Stores
| New Code | Description |
|----------|-------------|
| ST-001 | First store |
| ST-002 | Second store |
| ... | Sequential numbering |

---

## Regeneration Plan

### Phase 1: Preparation

#### Step 1.1: Backup Current Data
```sql
-- Create backup tables
CREATE TABLE warehouses_backup AS SELECT * FROM warehouses;
CREATE TABLE stores_backup AS SELECT * FROM stores;
```

#### Step 1.2: Document Current Code-to-ID Mapping
```sql
-- Save current mappings for reference
SELECT id, code, name FROM warehouses ORDER BY created_at;
SELECT id, code, name, warehouse_id FROM stores ORDER BY created_at;
```

### Phase 2: Database Update

#### Step 2.1: Update Warehouse Codes
```sql
-- Use a CTE with ROW_NUMBER to generate sequential codes
WITH warehouse_order AS (
    SELECT id, 
           ROW_NUMBER() OVER (ORDER BY created_at) as row_num
    FROM warehouses
    WHERE is_active = true
)
UPDATE warehouses w
SET code = 'WH-' || LPAD(wo.row_num::TEXT, 3, '0')
FROM warehouse_order wo
WHERE w.id = wo.id;

-- Handle inactive warehouses separately if needed
UPDATE warehouses 
SET code = 'WH-INACTIVE-' || LPAD(id::TEXT, 3, '0')
WHERE is_active = false;
```

#### Step 2.2: Update Store Codes
```sql
-- Use a CTE with ROW_NUMBER to generate sequential codes
WITH store_order AS (
    SELECT id, 
           ROW_NUMBER() OVER (ORDER BY created_at) as row_num
    FROM stores
    WHERE is_active = true
)
UPDATE stores s
SET code = 'ST-' || LPAD(so.row_num::TEXT, 3, '0')
FROM store_order so
WHERE s.id = so.id;

-- Handle inactive stores separately if needed
UPDATE stores 
SET code = 'ST-INACTIVE-' || LPAD(id::TEXT, 3, '0')
WHERE is_active = false;
```

### Phase 3: Verification

#### Step 3.1: Verify Unique Constraints
```sql
-- Check for duplicate codes
SELECT code, COUNT(*) FROM warehouses GROUP BY code HAVING COUNT(*) > 1;
SELECT code, COUNT(*) FROM stores GROUP BY code HAVING COUNT(*) > 1;

-- Verify all codes are updated
SELECT id, code, name FROM warehouses ORDER BY code;
SELECT id, code, name, warehouse_id FROM stores ORDER BY code;
```

#### Step 3.2: Verify Foreign Key Integrity
```sql
-- Verify inventory records still reference valid warehouses/stores
SELECT COUNT(*) as orphan_inventory 
FROM inventory i 
WHERE i.warehouse_id IS NOT NULL 
  AND NOT EXISTS (SELECT 1 FROM warehouses w WHERE w.id = i.warehouse_id);

SELECT COUNT(*) as orphan_store_inventory 
FROM inventory i 
WHERE i.store_id IS NOT NULL 
  AND NOT EXISTS (SELECT 1 FROM stores s WHERE s.id = i.store_id);
```

### Phase 4: Application Updates

#### Step 4.1: Update CSV Import Documentation
- Update any documentation that references old warehouse/store codes
- Notify users of new code format for CSV imports

#### Step 4.2: Update Test Files (if any contain hardcoded codes)
- Search for hardcoded codes in test files
- Update to use new code format

---

## Rollback Plan

If issues arise after the update:

```sql
-- Restore from backup tables
BEGIN;

-- Update warehouses from backup
UPDATE warehouses w
SET code = wb.code
FROM warehouses_backup wb
WHERE w.id = wb.id;

-- Update stores from backup
UPDATE stores s
SET code = sb.code
FROM stores_backup sb
WHERE s.id = sb.id;

COMMIT;

-- Or complete restore (destructive)
DROP TABLE warehouses;
DROP TABLE stores;
CREATE TABLE warehouses AS SELECT * FROM warehouses_backup;
CREATE TABLE stores AS SELECT * FROM stores_backup;
```

---

## Order of Operations

```mermaid
flowchart TD
    A[1. Backup Current Data] --> B[2. Document Current Mappings]
    B --> C[3. Update Warehouse Codes]
    C --> D[4. Update Store Codes]
    D --> E[5. Verify Unique Constraints]
    E --> F[6. Verify FK Integrity]
    F --> G[7. Update Documentation]
    G --> H[8. Notify Users]
    
    C -->|Issue| ROLLBACK[Rollback from Backup]
    D -->|Issue| ROLLBACK
```

---

## Risk Assessment

| Risk | Likelihood | Impact | Mitigation |
|------|------------|--------|------------|
| Duplicate codes generated | Low | High | Use ROW_NUMBER with proper ordering |
| CSV imports fail | Medium | Medium | Update documentation, notify users |
| UI display issues | Low | Low | Codes display automatically from DB |
| Backup needed | Low | High | Full backup tables created first |

---

## Summary

The `code` column regeneration is a **low-risk operation** because:

1. **No foreign key dependencies** - All relationships use UUID `id` columns
2. **Simple UPDATE statements** - No complex data migration required
3. **Easy rollback** - Backup tables allow quick restoration
4. **Minimal application impact** - Only CSV import users need notification

The operation can be performed safely with proper backup and verification steps.

---

## Next Steps

1. **Review this plan** with stakeholders
2. **Schedule maintenance window** for database updates
3. **Execute Phase 1-4** in order
4. **Monitor** for any issues after deployment
5. **Update user documentation** with new code format
