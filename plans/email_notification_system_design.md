# Email Notification System Design Document

## Executive Summary

This document provides a comprehensive analysis and design for implementing an automated email notification system that triggers when a client completes an order in the B2B Nuvetia application.

---

## 1. Current Order Processing Flow Analysis

### 1.1 Existing Flow

```
┌─────────────┐
│   Catalog   │
│  (Browse)   │
└──────┬──────┘
       │ Add items to cart
       ▼
┌─────────────┐
│  Checkout   │
│  (Review)   │
└──────┬──────┘
       │ Click "Dërgo Porosinë"
       ▼
┌─────────────┐
│OrderSuccess │
│ (Display)   │
└─────────────┘
```

### 1.2 Key Findings

| Component | Current State | Issue |
|-----------|---------------|-------|
| [`Checkout.tsx`](pages/Checkout.tsx) | Displays order items, calculates totals | No order creation logic |
| [`OrderSuccess.tsx`](pages/OrderSuccess.tsx) | Shows success message with hardcoded order ID | No database persistence |
| Order Creation | **NOT IMPLEMENTED** | Orders are not saved to database |
| Email Notification | **NOT IMPLEMENTED** | No email service integrated |

### 1.3 Database Schema (Available)

The database schema defines the following tables for orders:

#### `orders` Table
```sql
CREATE TABLE orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_number VARCHAR(50) UNIQUE NOT NULL,
    user_id UUID REFERENCES users(id),
    business_id UUID REFERENCES businesses(id),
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
```

#### `order_items` Table
```sql
CREATE TABLE order_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id UUID REFERENCES orders(id) ON DELETE CASCADE,
    product_id UUID REFERENCES products(id),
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
```

### 1.4 Type Definitions

From [`types/supabase.ts`](types/supabase.ts):

```typescript
export interface Order {
  id: string;
  order_number: string;
  user_id: string | null;
  business_id: string | null;
  status: OrderStatus;
  payment_status: PaymentStatus;
  subtotal: number;
  tax_amount: number | null;
  shipping_amount: number | null;
  discount_amount: number | null;
  total_amount: number;
  // ... shipping and tracking fields
  ordered_at: string | null;
  confirmed_at: string | null;
  shipped_at: string | null;
  delivered_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface OrderItem {
  id: string;
  order_id: string;
  product_id: string | null;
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
```

---

## 2. Integration Point Identification

### 2.1 Recommended Integration Point

The email notification should be triggered **after successful order creation** in the database. The optimal integration point is:

```
┌─────────────┐
│   Catalog   │
└──────┬──────┘
       │
       ▼
┌─────────────┐
│  Checkout   │
└──────┬──────┘
       │ Click "Dërgo Porosinë"
       ▼
┌─────────────────────────────┐
│  createOrder() Function     │  ← NEW: Create order in DB
│  - Insert order record      │
│  - Insert order items       │
│  - Update inventory         │
└──────┬──────────────────────┘
       │ On success
       ▼
┌─────────────────────────────┐
│  sendOrderNotification()    │  ← NEW: Send email
│  - Fetch order details      │
│  - Format email content     │
│  - Send to distribution list│
└──────┬──────────────────────┘
       │ On success or error
       ▼
┌─────────────┐
│OrderSuccess │
│  (Display)  │
└─────────────┘
```

### 2.2 Data Available at Integration Point

When the order is created, the following data will be available:

| Data Source | Fields Available |
|-------------|------------------|
| Order Items (from cart) | `product.id`, `product.name`, `product.barcode`, `product.price`, `quantity` |
| User Session | `user.id`, `user.email`, `user.name`, `user.businessName` |
| Calculated Values | `subtotal`, `tax_amount`, `total_amount` |
| Generated Values | `order_number`, `order.id`, `ordered_at` |

### 2.3 Additional Data Requirements

The following data needs to be fetched or provided:

| Data | Source | Notes |
|------|--------|-------|
| Customer shipping address | User profile/business table | Currently not in cart state |
| Warehouse ID | Default warehouse or selection | Needed for inventory allocation |
| Business ID | User's business record | Links order to business |

---

## 3. Email Notification System Architecture

### 3.1 Email Service Provider Recommendation

**Recommended: Supabase Edge Functions with Resend**

| Provider | Pros | Cons | Recommendation |
|----------|------|------|----------------|
| **Resend** | - Native Supabase integration<br>- Simple API<br>- Good free tier<br>- Fast delivery | - Newer service | ✅ **RECOMMENDED** |
| SendGrid | - Mature service<br>- High deliverability | - Complex setup<br>- Costly at scale | Alternative |
| Supabase Email | - Built-in | - Limited features<br>- Transactional only | Not suitable |

**Why Resend?**
- Native integration with Supabase Edge Functions
- Simple REST API
- 3,000 free emails/month
- Excellent TypeScript support
- Fast delivery times

### 3.2 System Architecture

```mermaid
graph TB
    subgraph Frontend
        A[Checkout Page] -->|Click Submit| B[createOrder Function]
    end

    subgraph Backend Logic
        B --> C[Insert Order Record]
        C --> D[Insert Order Items]
        D --> E[Update Inventory]
        E -->|Success| F[sendOrderNotification]
    end

    subgraph Email Service
        F --> G[Fetch Order Details]
        G --> H[Format Email Template]
        H --> I[Call Resend API]
        I --> J[Send to Distribution List]
    end

    subgraph Recipients
        J --> K[arsenhaliti27@gmail.com]
        J --> L[kleidishala2@gmail.com]
        J --> M[info@nuvetia.al]
        J --> N[halitiarsen22@gmail.com]
    end

    E -->|Error| O[Log Error]
    I -->|Error| O
    O --> P[Show Success to User]
    J -->|Success| P
```

### 3.3 Email Template Structure

#### Subject Line
```
📦 New Order Received - ORD-{order_number}
```

#### Email Body (HTML)

```html
<!DOCTYPE html>
<html>
<head>
    <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background: #137FEC; color: white; padding: 20px; text-align: center; }
        .content { background: #f8fafc; padding: 20px; border-radius: 8px; }
        .order-info { background: white; padding: 15px; margin: 10px 0; border-radius: 5px; }
        .product-row { display: flex; justify-content: space-between; padding: 10px 0; border-bottom: 1px solid #eee; }
        .total { font-size: 18px; font-weight: bold; text-align: right; margin-top: 20px; }
        .footer { text-align: center; margin-top: 20px; color: #666; font-size: 12px; }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>B2B Nuvetia</h1>
            <p>New Order Notification</p>
        </div>
        <div class="content">
            <h2>Order Details</h2>
            <div class="order-info">
                <p><strong>Order ID:</strong> {order_number}</p>
                <p><strong>Order Date:</strong> {ordered_at}</p>
                <p><strong>Customer:</strong> {customer_name}</p>
                <p><strong>Business:</strong> {business_name}</p>
                <p><strong>Email:</strong> {customer_email}</p>
            </div>

            <h3>Products Ordered</h3>
            <div class="order-info">
                <!-- Product rows -->
                <div class="product-row">
                    <span>{product_name} (x{quantity})</span>
                    <span>${total}</span>
                </div>
            </div>

            <div class="total">
                <p>Subtotal: ${subtotal}</p>
                <p>Tax (8%): ${tax_amount}</p>
                <p><strong>Total: ${total_amount}</strong></p>
            </div>
        </div>
        <div class="footer">
            <p>This is an automated notification from B2B Nuvetia Platform.</p>
            <p>© 2026 B2B Nuvetia. All rights reserved.</p>
        </div>
    </div>
</body>
</html>
```

### 3.4 Error Handling Strategy

The error handling must **not disrupt the order completion workflow**:

```mermaid
graph LR
    A[Order Created] --> B{Send Email?}
    B -->|Yes| C[Call Email Service]
    B -->|No| D[Skip Email]
    C -->|Success| E[Log Success]
    C -->|Error| F[Log Error]
    F --> G[Continue to Success Page]
    E --> G
    D --> G
    G --> H[Show Order Success to User]
```

**Error Handling Principles:**

1. **Non-blocking**: Email failures should not prevent order completion
2. **Logging**: All email attempts (success/failure) should be logged
3. **Retry**: Implement exponential backoff for transient failures
4. **Fallback**: Store failed emails for manual retry
5. **User Experience**: User always sees success page regardless of email status

### 3.5 Configuration Storage

| Configuration | Storage Location | Access Method |
|---------------|------------------|---------------|
| Resend API Key | Environment Variable | `VITE_RESEND_API_KEY` |
| Distribution List | Environment Variable | `VITE_ORDER_NOTIFICATION_EMAILS` |
| Email Templates | Code/Constants | `lib/email-templates.ts` |
| Retry Settings | Code Constants | `lib/email-service.ts` |

**Environment Variables (`.env.local`):**
```env
VITE_RESEND_API_KEY=re_xxxxxxxxxxxxx
VITE_ORDER_NOTIFICATION_EMAILS=arsenhaliti27@gmail.com,kleidishala2@gmail.com,info@nuvetia.al,halitiarsen22@gmail.com
```

---

## 4. Detailed Implementation Plan

### 4.1 Files to Create

| File | Purpose |
|------|---------|
| `lib/orders.ts` | Order creation and management functions |
| `lib/email-service.ts` | Email notification service using Resend |
| `lib/email-templates.ts` | Email template generators |
| `types/email.ts` | Email-related type definitions |

### 4.2 Files to Modify

| File | Changes |
|------|---------|
| `pages/Checkout.tsx` | Add order creation logic before navigation |
| `pages/OrderSuccess.tsx` | Update to use actual order data |
| `App.tsx` | Pass user data to Checkout for order creation |
| `.env.local` | Add Resend API key and distribution list |
| `package.json` | Add Resend SDK dependency |

### 4.3 Function Signatures and Interfaces

#### `lib/orders.ts`

```typescript
/**
 * Create a new order in the database
 * @param orderData - Order details including items and customer info
 * @returns The created order with items
 */
export async function createOrder(
  orderData: CreateOrderInput
): Promise<OrderWithItems> {
  // Implementation
}

/**
 * Interface for order creation input
 */
export interface CreateOrderInput {
  userId: string;
  businessId?: string;
  items: Array<{
    productId: string;
    quantity: number;
    unitPrice: number;
    warehouseId?: string;
  }>;
  shippingAddress?: {
    line1: string;
    line2?: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
  };
  notes?: string;
}

/**
 * Generate a unique order number
 * @returns A unique order number (e.g., ORD-2024-00001)
 */
export async function generateOrderNumber(): Promise<string> {
  // Implementation
}

/**
 * Get order details by ID with items and product info
 * @param orderId - The order UUID
 * @returns Order with items and product details
 */
export async function getOrderById(
  orderId: string
): Promise<OrderWithItems | null> {
  // Implementation
}
```

#### `lib/email-service.ts`

```typescript
/**
 * Send order notification email to distribution list
 * @param orderData - Order details to include in email
 * @returns Result indicating success or failure
 */
export async function sendOrderNotification(
  orderData: OrderNotificationData
): Promise<EmailResult> {
  // Implementation
}

/**
 * Interface for order notification data
 */
export interface OrderNotificationData {
  orderNumber: string;
  orderId: string;
  customerName: string;
  customerEmail: string;
  businessName?: string;
  orderedAt: string;
  items: Array<{
    productName: string;
    productBarcode: string;
    quantity: number;
    unitPrice: number;
    total: number;
  }>;
  subtotal: number;
  taxAmount: number;
  totalAmount: number;
}

/**
 * Result of email sending operation
 */
export interface EmailResult {
  success: boolean;
  messageId?: string;
  error?: string;
}

/**
 * Send email using Resend API
 * @param to - Recipient email addresses
 * @param subject - Email subject
 * @param html - HTML email content
 * @returns Email result
 */
async function sendViaResend(
  to: string[],
  subject: string,
  html: string
): Promise<EmailResult> {
  // Implementation
}
```

#### `lib/email-templates.ts`

```typescript
/**
 * Generate HTML email template for order notification
 * @param data - Order notification data
 * @returns HTML string for email body
 */
export function generateOrderEmailTemplate(
  data: OrderNotificationData
): string {
  // Implementation
}

/**
 * Generate email subject line
 * @param orderNumber - The order number
 * @returns Subject line string
 */
export function generateOrderEmailSubject(
  orderNumber: string
): string {
  return `📦 New Order Received - ${orderNumber}`;
}
```

#### `types/email.ts`

```typescript
/**
 * Email configuration
 */
export interface EmailConfig {
  apiKey: string;
  fromEmail: string;
  fromName: string;
  distributionList: string[];
}

/**
 * Email template data
 */
export interface EmailTemplateData {
  subject: string;
  html: string;
  text?: string;
}
```

### 4.4 Step-by-Step Implementation Approach

#### Phase 1: Setup and Configuration

1. **Add Resend SDK dependency**
   ```bash
   npm install resend
   ```

2. **Configure environment variables**
   - Add `VITE_RESEND_API_KEY` to `.env.local`
   - Add `VITE_ORDER_NOTIFICATION_EMAILS` to `.env.local`

3. **Create type definitions**
   - Create `types/email.ts` with email-related types

#### Phase 2: Email Service Implementation

4. **Create email templates**
   - Create `lib/email-templates.ts` with template generators

5. **Create email service**
   - Create `lib/email-service.ts` with Resend integration
   - Implement error handling and retry logic
   - Add logging for all email operations

#### Phase 3: Order Management Implementation

6. **Create order functions**
   - Create `lib/orders.ts` with order creation logic
   - Implement `generateOrderNumber()` function
   - Implement `createOrder()` function with transaction support
   - Implement `getOrderById()` function

#### Phase 4: Frontend Integration

7. **Update Checkout page**
   - Modify `pages/Checkout.tsx` to call `createOrder()` on submit
   - Add loading state during order creation
   - Handle errors gracefully

8. **Update OrderSuccess page**
   - Modify `pages/OrderSuccess.tsx` to receive and display actual order data
   - Remove hardcoded order ID

9. **Update App component**
   - Pass user data to Checkout component
   - Handle order creation state

#### Phase 5: Testing and Validation

10. **Test order creation flow**
    - Verify order is saved to database
    - Verify order items are created
    - Verify inventory is updated

11. **Test email notification**
    - Verify email is sent to all recipients
    - Verify email content is correct
    - Verify error handling works

12. **Test error scenarios**
    - Test with invalid email configuration
    - Test with network failures
    - Verify order completion is not affected

---

## 5. Security Considerations

### 5.1 API Key Security

- Store Resend API key in environment variables (`.env.local`)
- Never commit `.env.local` to version control
- Use Supabase Edge Functions for server-side email sending (future enhancement)

### 5.2 Data Privacy

- Only send necessary order information in emails
- Mask sensitive customer data if needed
- Ensure email distribution list is secure

### 5.3 Rate Limiting

- Implement rate limiting for email sending
- Add delays between batch emails if needed
- Monitor Resend API usage

---

## 6. Future Enhancements

| Enhancement | Description | Priority |
|-------------|-------------|----------|
| Supabase Edge Function | Move email sending to server-side Edge Function | High |
| Email Templates in Database | Store templates in database for easy editing | Medium |
| Customer Email Notifications | Send confirmation email to customer | Medium |
| Order Status Updates | Send emails on order status changes | Medium |
| Email Analytics | Track email open rates and clicks | Low |
| Multi-language Support | Send emails in customer's preferred language | Low |

---

## 7. Summary

This design document provides a comprehensive plan for implementing an automated email notification system for the B2B Nuvetia application. The key points are:

1. **Current State**: Order creation is not implemented; email notifications are not integrated
2. **Integration Point**: Email should be sent after successful order creation
3. **Email Service**: Resend is recommended for its simplicity and Supabase integration
4. **Error Handling**: Non-blocking approach ensures order completion is never disrupted
5. **Implementation**: 5 phases covering setup, email service, order management, frontend integration, and testing

The implementation will require creating 4 new files and modifying 5 existing files, with a total of approximately 12 implementation steps.
