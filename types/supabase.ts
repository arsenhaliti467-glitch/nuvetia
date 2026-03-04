// ============================================
// ENUM TYPES
// ============================================

export type UserRole = 'admin' | 'business' | 'customer';
export type OrderStatus = 'pending' | 'confirmed' | 'processing' | 'shipped' | 'delivered' | 'cancelled' | 'refunded';
export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'refunded';
export type InventoryStatus = 'available' | 'low_stock' | 'out_of_stock' | 'reserved';
export type NotificationType = 'order' | 'inventory' | 'system' | 'promotion';
export type BusinessStatus = 'pending' | 'verified' | 'rejected';

/**
 * Location type for inventory - specifies whether inventory is at a warehouse or store
 */
export type LocationType = 'warehouse' | 'store';

/**
 * Transaction type for inventory movements and audit trail
 */
export type TransactionType = 'add' | 'remove' | 'adjust' | 'transfer_in' | 'transfer_out' | 'return' | 'damage' | 'expired';

// ============================================
// DATABASE TABLES
// ============================================

// Users Table
export interface User {
  id: string;
  email: string;
  password_hash: string;
  first_name: string | null;
  last_name: string | null;
  phone: string | null;
  role: UserRole;
  is_active: boolean;
  email_verified_at: string | null;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
}

export type UserInsert = Omit<User, 'id' | 'created_at' | 'updated_at'>;
export type UserUpdate = Partial<Omit<User, 'id' | 'created_at'>>;

// Businesses Table
export interface Business {
  id: string;
  user_id: string;
  business_name: string;
  business_email: string | null;
  business_phone: string | null;
  tax_id: string | null;
  registration_number: string | null;
  business_type: string | null;
  website: string | null;
  description: string | null;
  logo_url: string | null;
  address_line1: string | null;
  address_line2: string | null;
  city: string | null;
  state: string | null;
  postal_code: string | null;
  country: string | null;
  status: BusinessStatus;
  verified_at: string | null;
  created_at: string;
  updated_at: string;
}

export type BusinessInsert = Omit<Business, 'id' | 'created_at' | 'updated_at'>;
export type BusinessUpdate = Partial<Omit<Business, 'id' | 'created_at'>>;

// Brands Table
export interface Brand {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  logo_url: string | null;
  website: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export type BrandInsert = Omit<Brand, 'id' | 'created_at' | 'updated_at'>;
export type BrandUpdate = Partial<Omit<Brand, 'id' | 'created_at'>>;

// Products Table
export interface Product {
  id: string;
  sku: string;
  name: string;
  slug: string;
  description: string | null;
  short_description: string | null;
  brand_id: string | null;
  business_id: string | null;
  category_id: string | null;
  base_price: number;
  cost_price: number | null;
  compare_at_price: number | null;
  weight: number | null;
  weight_unit: string | null;
  dimensions_length: number | null;
  dimensions_width: number | null;
  dimensions_height: number | null;
  dimensions_unit: string | null;
  image_url: string | null;
  is_active: boolean;
  is_featured: boolean;
  min_order_quantity: number | null;
  max_order_quantity: number | null;
  lead_time_days: number | null;
  created_at: string;
  updated_at: string;
}

export type ProductInsert = Omit<Product, 'id' | 'created_at' | 'updated_at'>;
export type ProductUpdate = Partial<Omit<Product, 'id' | 'created_at'>>;

// Warehouses Table
export interface Warehouse {
  id: string;
  name: string;
  code: string;
  address_line1: string | null;
  address_line2: string | null;
  city: string | null;
  state: string | null;
  postal_code: string | null;
  country: string | null;
  contact_name: string | null;
  contact_phone: string | null;
  contact_email: string | null;
  is_active: boolean;
  is_primary: boolean;
  created_at: string;
  updated_at: string;
}

export type WarehouseInsert = Omit<Warehouse, 'id' | 'created_at' | 'updated_at'>;
export type WarehouseUpdate = Partial<Omit<Warehouse, 'id' | 'created_at'>>;

// Stores Table
/**
 * Physical retail/store locations that belong to a warehouse
 * Relationship: 1 warehouse → many stores
 */
export interface Store {
  id: string;
  name: string;
  code: string;
  warehouse_id: string;
  address_line1: string | null;
  address_line2: string | null;
  city: string | null;
  state: string | null;
  postal_code: string | null;
  country: string | null;
  contact_name: string | null;
  contact_phone: string | null;
  contact_email: string | null;
  operating_hours: Record<string, unknown> | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export type StoreInsert = Omit<Store, 'id' | 'created_at' | 'updated_at'>;
export type StoreUpdate = Partial<Omit<Store, 'id' | 'created_at'>>;

// Inventory Table
/**
 * Updated to support both warehouse and store locations
 * Relationship: 1 product → many inventory records (one per location)
 * Constraint: unique (product_id, location_type, warehouse_id, store_id)
 */
export interface Inventory {
  id: string;
  product_id: string;
  location_type: LocationType;
  warehouse_id: string | null;
  store_id: string | null;
  quantity_available: number;
  quantity_reserved: number;
  quantity_on_hand: number;
  reorder_level: number | null;
  reorder_quantity: number | null;
  min_quantity: number;
  status: InventoryStatus;
  last_restocked_at: string | null;
  last_updated: string;
  created_at: string;
  updated_at: string;
}

export type InventoryInsert = Omit<Inventory, 'id' | 'created_at' | 'updated_at' | 'quantity_on_hand' | 'status'>;
export type InventoryUpdate = Partial<Omit<Inventory, 'id' | 'created_at' | 'quantity_on_hand' | 'status'>>;

// Inventory Transactions Table
/**
 * Audit trail for tracking all inventory movements and changes
 * Relationship: 1 product → many inventory transactions
 */
export interface InventoryTransaction {
  id: string;
  product_id: string;
  location_type: LocationType;
  location_id: string;
  transaction_type: TransactionType;
  quantity_change: number;
  previous_quantity: number;
  new_quantity: number;
  reference_id: string | null;
  reference_type: string | null;
  notes: string | null;
  created_by: string | null;
  created_at: string;
}

export type InventoryTransactionInsert = Omit<InventoryTransaction, 'id' | 'created_at'>;
export type InventoryTransactionUpdate = Partial<Omit<InventoryTransaction, 'id' | 'created_at'>>;

// Orders Table
export interface Order {
  id: string;
  order_number: string;
  user_id: string | null;
  business_id: string | null;
  customer_name: string | null;
  customer_email: string | null;
  customer_phone: string | null;
  customer_address: string | null;
  status: OrderStatus;
  payment_status: PaymentStatus;
  subtotal: number;
  tax_amount: number | null;
  shipping_amount: number | null;
  discount_amount: number | null;
  total_amount: number;
  shipping_address_line1: string | null;
  shipping_address_line2: string | null;
  shipping_city: string | null;
  shipping_state: string | null;
  shipping_postal_code: string | null;
  shipping_country: string | null;
  shipping_method: string | null;
  tracking_number: string | null;
  notes: string | null;
  ordered_at: string | null;
  confirmed_at: string | null;
  shipped_at: string | null;
  delivered_at: string | null;
  created_at: string;
  updated_at: string;
}

export type OrderInsert = Omit<Order, 'id' | 'order_number' | 'created_at' | 'updated_at'>;
export type OrderUpdate = Partial<Omit<Order, 'id' | 'order_number' | 'created_at'>>;

// Order Items Table
export interface OrderItem {
  id: string;
  order_id: string;
  product_id: string | null;
  product_name: string | null;
  warehouse_id: string | null;
  quantity: number;
  unit_price: number;
  subtotal: number;
  discount_amount: number | null;
  tax_amount: number | null;
  total_amount: number;
  notes: string | null;
  created_at: string;
}

export type OrderItemInsert = Omit<OrderItem, 'id' | 'created_at'>;
export type OrderItemUpdate = Partial<Omit<OrderItem, 'id' | 'created_at'>>;

// Notifications Table
export interface Notification {
  id: string;
  user_id: string;
  type: NotificationType;
  title: string;
  message: string;
  data: Record<string, unknown> | null;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
}

export type NotificationInsert = Omit<Notification, 'id' | 'created_at'>;
export type NotificationUpdate = Partial<Omit<Notification, 'id' | 'created_at'>>;

// Password Resets Table
export interface PasswordReset {
  id: string;
  email: string;
  token: string;
  expires_at: string;
  created_at: string;
  used_at: string | null;
}

export type PasswordResetInsert = Omit<PasswordReset, 'id' | 'created_at'>;

// Supplier Searches Table (AI Search History)
export interface SupplierSearch {
  id: string;
  user_id: string;
  search_query: string;
  filters: Record<string, unknown> | null;
  results_count: number | null;
  session_id: string | null;
  created_at: string;
}

export type SupplierSearchInsert = Omit<SupplierSearch, 'id' | 'created_at'>;
export type SupplierSearchUpdate = Partial<Omit<SupplierSearch, 'id' | 'created_at'>>;

// ============================================
// JOIN TYPES (For common queries)
// ============================================

export interface ProductWithBrand extends Product {
  brand: Brand | null;
}

export interface ProductWithInventory extends Product {
  inventory: Inventory[];
}

export interface ProductFullDetails extends Product {
  brand: Brand | null;
  business: Business | null;
  inventory: Inventory[];
}

export interface OrderWithItems extends Order {
  items: OrderItem[];
  user?: User | null;
}

export interface OrderItemWithProduct extends OrderItem {
  product: Product | null;
}

export interface InventoryWithProduct extends Inventory {
  product: Product | null;
}

export interface InventoryWithWarehouse extends Inventory {
  warehouse: Warehouse | null;
}

export interface InventoryWithStore extends Inventory {
  store: Store | null;
}

export interface StoreWithWarehouse extends Store {
  warehouse: Warehouse | null;
}

export interface InventoryTransactionWithDetails extends InventoryTransaction {
  product: Product | null;
  location: Warehouse | Store | null;
  user: User | null;
}

export interface BusinessWithUser extends Business {
  user: User | null;
}

export interface NotificationWithUser extends Notification {
  user: User | null;
}

// ============================================
// AUTH TYPES
// ============================================

export interface AuthSession {
  access_token: string;
  refresh_token: string;
  expires_at: number;
  token_type: string;
}

export interface AuthUser {
  id: string;
  email: string;
  email_confirmed_at: string | null;
  phone: string | null;
  created_at: string;
  role: UserRole;
  aud: string;
  app_metadata: Record<string, unknown>;
  user_metadata: Record<string, unknown>;
}

export interface SignUpData {
  email: string;
  password: string;
  options?: {
    data?: Record<string, unknown>;
  };
}

export interface SignInData {
  email: string;
  password: string;
}

export interface OAuthProvider {
  provider: 'google' | 'github' | 'discord';
  options?: {
    redirectTo?: string;
    scopes?: string;
  };
}

// ============================================
// API RESPONSE TYPES
// ============================================

export interface ApiResponse<T> {
  data: T | null;
  error: Error | null;
}

export interface PaginatedResponse<T> {
  data: T[];
  count: number | null;
  nextPage: number | null;
  totalPages: number | null;
}

// ============================================
// DATABASE ENUM TYPES (For RLS and validation)
// ============================================

export const USER_ROLES: UserRole[] = ['admin', 'business', 'customer'];
export const ORDER_STATUSES: OrderStatus[] = ['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled', 'refunded'];
export const PAYMENT_STATUSES: PaymentStatus[] = ['pending', 'paid', 'failed', 'refunded'];
export const INVENTORY_STATUSES: InventoryStatus[] = ['available', 'low_stock', 'out_of_stock', 'reserved'];
export const NOTIFICATION_TYPES: NotificationType[] = ['order', 'inventory', 'system', 'promotion'];
export const BUSINESS_STATUSES: BusinessStatus[] = ['pending', 'verified', 'rejected'];
export const LOCATION_TYPES: LocationType[] = ['warehouse', 'store'];
export const TRANSACTION_TYPES: TransactionType[] = ['add', 'remove', 'adjust', 'transfer_in', 'transfer_out', 'return', 'damage', 'expired'];

// ============================================
// SUPABASE TABLE NAMES
// ============================================

export const TABLE_NAMES = {
  USERS: 'users',
  BUSINESSES: 'businesses',
  BRANDS: 'brands',
  PRODUCTS: 'products',
  WAREHOUSES: 'warehouses',
  STORES: 'stores',
  INVENTORY: 'inventory',
  INVENTORY_TRANSACTIONS: 'inventory_transactions',
  ORDERS: 'orders',
  ORDER_ITEMS: 'order_items',
  NOTIFICATIONS: 'notifications',
  PASSWORD_RESETS: 'password_resets',
  SUPPLIER_SEARCHES: 'supplier_searches',
} as const;

// ============================================
// TYPE EXPORTS FOR SUPABASE CLIENT
// ============================================

export type Tables = {
  users: User;
  businesses: Business;
  brands: Brand;
  products: Product;
  product_images: ProductImage;
  warehouses: Warehouse;
  stores: Store;
  inventory: Inventory;
  inventory_transactions: InventoryTransaction;
  orders: Order;
  order_items: OrderItem;
  notifications: Notification;
  password_resets: PasswordReset;
  supplier_searches: SupplierSearch;
};

export type InsertTables = {
  users: UserInsert;
  businesses: BusinessInsert;
  brands: BrandInsert;
  products: ProductInsert;
  product_images: ProductImageInsert;
  warehouses: WarehouseInsert;
  stores: StoreInsert;
  inventory: InventoryInsert;
  inventory_transactions: InventoryTransactionInsert;
  orders: OrderInsert;
  order_items: OrderItemInsert;
  notifications: NotificationInsert;
  password_resets: PasswordResetInsert;
  supplier_searches: SupplierSearchInsert;
};

export type UpdateTables = {
  users: UserUpdate;
  businesses: BusinessUpdate;
  brands: BrandUpdate;
  products: ProductUpdate;
  product_images: ProductImageUpdate;
  warehouses: WarehouseUpdate;
  stores: StoreUpdate;
  inventory: InventoryUpdate;
  inventory_transactions: InventoryTransactionUpdate;
  orders: OrderUpdate;
  order_items: OrderItemUpdate;
  notifications: NotificationUpdate;
  supplier_searches: SupplierSearchUpdate;
};

// ============================================
// PRODUCT IMAGES TYPE
// ============================================

export interface ProductImage {
  id: string;
  product_id: string;
  image_url: string;
  alt_text: string | null;
  sort_order: number;
  is_primary: boolean;
  file_size: number | null;
  file_type: string | null;
  created_at: string;
  updated_at: string;
}

export type ProductImageInsert = Omit<ProductImage, 'id' | 'created_at' | 'updated_at'>;
export type ProductImageUpdate = Partial<Omit<ProductImage, 'id' | 'created_at'>>;

export type Relationships = {
  users: {
    businesses: Business[];
  };
  products: {
    brand: Brand | null;
    business: Business | null;
    inventory: Inventory[];
    order_items: OrderItem[];
    inventory_transactions: InventoryTransaction[];
    images: ProductImage[];
  };
  product_images: {
    product: Product | null;
  };
  businesses: {
    user: User | null;
    products: Product[];
    orders: Order[];
  };
  brands: {
    products: Product[];
    images: ProductImage[];
  };
  warehouses: {
    inventory: Inventory[];
    stores: Store[];
  };
  stores: {
    warehouse: Warehouse | null;
    inventory: Inventory[];
  };
  inventory: {
    product: Product | null;
    warehouse: Warehouse | null;
    store: Store | null;
  };
  inventory_transactions: {
    product: Product | null;
    user: User | null;
  };
  orders: {
    user: User | null;
    business: Business | null;
    items: OrderItem[];
  };
  order_items: {
    order: Order | null;
    product: Product | null;
    warehouse: Warehouse | null;
  };
  notifications: {
    user: User | null;
  };
  supplier_searches: {
    user: User | null;
  };
};
