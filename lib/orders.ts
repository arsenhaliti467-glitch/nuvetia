import { supabase } from './supabase';
import { OrderNotificationData } from '../types/email';
import { sendOrderNotificationSafe } from './email-service';
import { createUserNotificationSafe, notifyAdminsSafe } from './notifications';

function normalizeCustomerOrderLabel(customerName?: string, customerEmail?: string): string {
  const normalizedName = String(customerName || '')
    .replace(/\s+/g, ' ')
    .trim();
  if (normalizedName) return normalizedName;

  const emailPrefix = String(customerEmail || '')
    .split('@')[0]
    .replace(/\s+/g, ' ')
    .trim();
  return emailPrefix || 'Customer';
}

function isOrderNumberUniqueViolation(error: any): boolean {
  const code = String(error?.code || '');
  const constraint = String(error?.constraint || '').toLowerCase();
  const message = String(error?.message || '').toLowerCase();

  if (code !== '23505') return false;

  return (
    constraint === 'orders_order_number_key' ||
    message.includes('orders_order_number_key') ||
    (message.includes('duplicate key') && message.includes('order_number'))
  );
}

async function getNextOrderSequence(
  userId: string | null,
  customerEmail: string,
  customerLabel: string
): Promise<number> {
  try {
    let query = supabase.from('orders').select('id', { count: 'exact', head: true });

    if (userId) {
      query = query.eq('user_id', userId);
    } else if (customerEmail.trim()) {
      query = query.ilike('customer_email', customerEmail.trim());
    } else {
      query = query.eq('customer_name', customerLabel);
    }

    const { count, error } = await query;
    if (error) {
      console.warn('[Orders] Failed to count existing customer orders. Defaulting sequence to 1.', error);
      return 1;
    }

    return (count || 0) + 1;
  } catch (err) {
    console.warn('[Orders] Unexpected error while counting customer orders. Defaulting sequence to 1.', err);
    return 1;
  }
}

function isOrdersUserForeignKeyViolation(error: any): boolean {
  const code = String(error?.code || '');
  const constraint = String(error?.constraint || '').toLowerCase();
  const message = String(error?.message || '').toLowerCase();

  if (code !== '23503') return false;

  return (
    constraint === 'orders_user_id_fkey' ||
    message.includes('orders_user_id_fkey') ||
    (message.includes('foreign key') && message.includes('user_id'))
  );
}

/**
 * Creates a new order in the database and sends notification email.
 */
export async function createOrder(orderData: {
  userId: string;
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
  customerAddress?: string;
  items: Array<{
    productId: string;
    productName: string;
    quantity: number;
    price: number;
  }>;
  subtotal: number;
  totalAmount: number;
}): Promise<{ orderId?: string; success: boolean; error?: string }> {
  try {
    console.log('[Orders] Creating new order...');

    const customerLabel = normalizeCustomerOrderLabel(orderData.customerName, orderData.customerEmail);

    const orderInsertBase = {
      customer_name: orderData.customerName,
      customer_email: orderData.customerEmail,
      customer_phone: orderData.customerPhone || null,
      customer_address: orderData.customerAddress || null,
      total_amount: orderData.totalAmount,
      subtotal: orderData.subtotal,
      discount_amount: 0,
      shipping_amount: 0,
      payment_status: 'pending',
      // Start as pending so admin can approve order and delivery in workflow.
      status: 'pending',
      ordered_at: new Date().toISOString(),
    };

    const insertOrderWithSequentialName = async (userIdForInsert: string | null) => {
      let nextSequence = await getNextOrderSequence(
        userIdForInsert,
        orderData.customerEmail,
        customerLabel
      );

      for (let attempt = 0; attempt < 100; attempt += 1) {
        const orderNumber = `${customerLabel} Order ${nextSequence}`;
        const { data, error } = await supabase
          .from('orders')
          .insert({
            ...orderInsertBase,
            order_number: orderNumber,
            user_id: userIdForInsert,
          })
          .select()
          .single();

        if (!error) {
          return { data, error: null as any };
        }

        if (isOrderNumberUniqueViolation(error)) {
          nextSequence += 1;
          continue;
        }

        return { data: null, error };
      }

      return {
        data: null,
        error: { message: 'Nuk u arrit krijimi i nje numri unik porosie pas disa tentativash.' },
      };
    };

    // Start a transaction by creating the order.
    // Some accounts exist in auth.users but not in public.users; in that case retry with null user_id.
    let { data: order, error: orderError } = await insertOrderWithSequentialName(orderData.userId);
    if (orderError && isOrdersUserForeignKeyViolation(orderError)) {
      console.warn(
        '[Orders] user_id does not exist in public.users. Retrying order insert with user_id = null.'
      );

      const retryResult = await insertOrderWithSequentialName(null);

      order = retryResult.data;
      orderError = retryResult.error;
    }

    if (orderError) {
      console.error('[Orders] Failed to create order:', orderError);
      return { success: false, error: orderError.message };
    }

    const orderId = order.id;
    console.log('[Orders] Order created with ID:', orderId);

    // Create order items
    const orderItems = orderData.items.map(item => {
      const lineSubtotal = item.quantity * item.price;
      return {
        order_id: orderId,
        product_id: item.productId,
        product_name: item.productName,
        quantity: item.quantity,
        unit_price: item.price,
        subtotal: lineSubtotal,
        discount_amount: 0,
        tax_amount: 0,
        total_amount: lineSubtotal,
      };
    });

    const { error: itemsError } = await supabase
      .from('order_items')
      .insert(orderItems);

    if (itemsError) {
      console.error('[Orders] Failed to create order items:', itemsError);
      // Attempt to clean up the order
      try {
        await supabase.from('orders').delete().eq('id', orderId);
      } catch (cleanupError) {
        console.error('[Orders] Failed to clean up order after items error:', cleanupError);
      }
      return { success: false, error: itemsError.message };
    }

    console.log('[Orders] Order items created successfully');

    // Prepare notification data
    const notificationData: OrderNotificationData = {
      orderId: orderId,
      customerName: orderData.customerName,
      customerEmail: orderData.customerEmail,
      customerPhone: orderData.customerPhone,
      customerAddress: orderData.customerAddress,
      items: orderData.items.map(item => ({
        productId: item.productId,
        productName: item.productName,
        quantity: item.quantity,
        price: item.price,
        subtotal: item.quantity * item.price,
      })),
      totalAmount: orderData.totalAmount,
      orderDate: new Date(order.created_at),
      status: order.status,
    };

    // Attempt to send notification email (best-effort; failures are handled internally).
    console.log('[Orders] Sending order notification email...');
    await sendOrderNotificationSafe(notificationData);

    // In-app notifications (non-blocking)
    void createUserNotificationSafe({
      userId: orderData.userId,
      type: 'order',
      title: 'Porosia u krijua',
      message: `Porosia ${order.order_number || orderId} u krijua me sukses.`,
      data: {
        order_id: orderId,
        order_number: order.order_number || null,
        total_amount: orderData.totalAmount,
      },
    });

    void notifyAdminsSafe({
      type: 'order',
      title: 'Porosi e re',
      message: `${orderData.customerName} krijoi porosine ${order.order_number || orderId}.`,
      data: {
        order_id: orderId,
        order_number: order.order_number || null,
        customer_email: orderData.customerEmail,
        total_amount: orderData.totalAmount,
      },
    });

    return { orderId: order.order_number || orderId, success: true };
  } catch (error: any) {
    console.error('[Orders] Unexpected error creating order:', error);
    return { success: false, error: error.message };
  }
}
