export interface OrderNotificationData {
  orderId: string;
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
  customerAddress?: string;
  items: OrderItem[];
  totalAmount: number;
  orderDate: Date;
  status: string;
}

export interface OrderItem {
  productId: string;
  productName: string;
  quantity: number;
  price: number;
  subtotal: number;
}

export interface NewAccountNotificationData {
  fullName: string;
  email: string;
  businessName?: string;
  businessType?: string;
  phone?: string;
  createdAt: Date;
}

export interface EmailResult {
  success: boolean;
  error?: string;
  messageId?: string;
}
