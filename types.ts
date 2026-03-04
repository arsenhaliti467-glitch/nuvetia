
export interface Product {
  id: string;
  barcode: string;
  name: string;
  brand: string;
  price: number;
  stock: number;
  lowStockThreshold: number;
  image?: string;
}

export interface OrderItem {
  product: Product;
  quantity: number;
}

export interface StockAdjustments {
  [productId: string]: {
    [location: string]: number;
  };
}

export enum Page {
  LOGIN = 'LOGIN',
  REGISTER = 'REGISTER',
  FORGOT_PASSWORD = 'FORGOT_PASSWORD',
  RESET_PASSWORD = 'RESET_PASSWORD',
  CATALOG = 'CATALOG',
  CHECKOUT = 'CHECKOUT',
  ADMIN_INVENTORY = 'ADMIN_INVENTORY',
  ADMIN_DASHBOARD = 'ADMIN_DASHBOARD',
  ADMIN_PRODUCTS_BY_MONTH = 'ADMIN_PRODUCTS_BY_MONTH',
  ORDER_SUCCESS = 'ORDER_SUCCESS',
  MY_ORDERS = 'MY_ORDERS',
  PROFILE = 'PROFILE',
  NOTIFICATIONS = 'NOTIFICATIONS',
  ADMIN_MERCHANTS = 'ADMIN_MERCHANTS',
  TERMS = 'TERMS',
  PRIVACY = 'PRIVACY'
}

export interface User {
  id?: string;
  name: string;
  role: 'USER' | 'ADMIN';
  email: string;
  isProfileConfirmed?: boolean;
  businessName?: string;
  creditLimit?: number;
  balance?: number;
}
