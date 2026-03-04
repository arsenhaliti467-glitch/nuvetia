import { OrderNotificationData, NewAccountNotificationData } from '../types/email';

function formatCurrencyALL(value: number): string {
  return new Intl.NumberFormat('sq-AL', {
    style: 'currency',
    currency: 'ALL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function generateOrderConfirmationEmail(data: OrderNotificationData): {
  subject: string;
  html: string;
  text: string;
} {
  const subject = `New Order #${data.orderId} - ${data.customerName}`;

  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background: #2563eb; color: white; padding: 20px; text-align: center; }
        .content { padding: 20px; background: #f9fafb; }
        .order-info { background: white; padding: 15px; margin: 15px 0; border-radius: 8px; }
        .items-table { width: 100%; border-collapse: collapse; margin: 15px 0; }
        .items-table th, .items-table td { padding: 12px; text-align: left; border-bottom: 1px solid #e5e7eb; }
        .items-table th { background: #f3f4f6; }
        .total { font-size: 18px; font-weight: bold; text-align: right; margin-top: 15px; }
        .footer { text-align: center; padding: 20px; color: #6b7280; font-size: 12px; }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <h1>New Order Received</h1>
        </div>
        <div class="content">
          <div class="order-info">
            <h2>Order #${data.orderId}</h2>
            <p><strong>Status:</strong> ${data.status}</p>
            <p><strong>Date:</strong> ${data.orderDate.toLocaleString('sq-AL')}</p>
          </div>

          <div class="order-info">
            <h3>Customer Information</h3>
            <p><strong>Name:</strong> ${data.customerName}</p>
            <p><strong>Email:</strong> ${data.customerEmail}</p>
            ${data.customerPhone ? `<p><strong>Phone:</strong> ${data.customerPhone}</p>` : ''}
            ${data.customerAddress ? `<p><strong>Address:</strong> ${data.customerAddress}</p>` : ''}
          </div>

          <div class="order-info">
            <h3>Order Items</h3>
            <table class="items-table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Quantity</th>
                  <th>Price</th>
                  <th>Subtotal</th>
                </tr>
              </thead>
              <tbody>
                ${data.items.map(item => `
                  <tr>
                    <td>${item.productName}</td>
                    <td>${item.quantity}</td>
                    <td>${formatCurrencyALL(item.price)}</td>
                    <td>${formatCurrencyALL(item.subtotal)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
            <div class="total">
              Total: ${formatCurrencyALL(data.totalAmount)}
            </div>
          </div>
        </div>
        <div class="footer">
          <p>This is an automated notification from Nuvetia B2B Platform.</p>
        </div>
      </div>
    </body>
    </html>
  `;

  const text = `
NEW ORDER #${data.orderId}
========================

Status: ${data.status}
Date: ${data.orderDate.toLocaleString('sq-AL')}

CUSTOMER INFORMATION
--------------------
Name: ${data.customerName}
Email: ${data.customerEmail}
${data.customerPhone ? `Phone: ${data.customerPhone}` : ''}
${data.customerAddress ? `Address: ${data.customerAddress}` : ''}

ORDER ITEMS
-----------
${data.items.map(item =>
  `- ${item.productName} x${item.quantity} @ ${formatCurrencyALL(item.price)} = ${formatCurrencyALL(item.subtotal)}`
).join('\n')}

TOTAL: ${formatCurrencyALL(data.totalAmount)}

---
This is an automated notification from Nuvetia B2B Platform.
  `;

  return { subject, html, text };
}

export function generateNewAccountNotificationEmail(data: NewAccountNotificationData): {
  subject: string;
  html: string;
  text: string;
} {
  const subject = `New Customer Account: ${data.email}`;

  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background: #0f172a; color: white; padding: 20px; text-align: center; }
        .content { padding: 20px; background: #f9fafb; }
        .card { background: white; padding: 15px; margin: 15px 0; border-radius: 8px; }
        .footer { text-align: center; padding: 20px; color: #6b7280; font-size: 12px; }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <h1>New Customer Registration</h1>
        </div>
        <div class="content">
          <div class="card">
            <h2>Account Details</h2>
            <p><strong>Name:</strong> ${data.fullName || '-'}</p>
            <p><strong>Email:</strong> ${data.email}</p>
            ${data.phone ? `<p><strong>Phone:</strong> ${data.phone}</p>` : ''}
            ${data.businessName ? `<p><strong>Business Name:</strong> ${data.businessName}</p>` : ''}
            ${data.businessType ? `<p><strong>Business Type:</strong> ${data.businessType}</p>` : ''}
            <p><strong>Created At:</strong> ${data.createdAt.toLocaleString('sq-AL')}</p>
          </div>
        </div>
        <div class="footer">
          <p>This is an automated notification from Nuvetia B2B Platform.</p>
        </div>
      </div>
    </body>
    </html>
  `;

  const text = `
NEW CUSTOMER REGISTRATION
=========================

Name: ${data.fullName || '-'}
Email: ${data.email}
${data.phone ? `Phone: ${data.phone}` : ''}
${data.businessName ? `Business Name: ${data.businessName}` : ''}
${data.businessType ? `Business Type: ${data.businessType}` : ''}
Created At: ${data.createdAt.toLocaleString('sq-AL')}

---
This is an automated notification from Nuvetia B2B Platform.
  `;

  return { subject, html, text };
}
