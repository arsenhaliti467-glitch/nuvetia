// @ts-nocheck
import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
import nodemailer from 'npm:nodemailer@6.10.0';

const REQUIRED_RECIPIENTS = [
  'arsenhaliti27@gmail.com',
  'kleidishala2@gmail.com',
];

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function formatCurrencyALL(value: number): string {
  return new Intl.NumberFormat('sq-AL', {
    style: 'currency',
    currency: 'ALL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(Number(value)) ? Number(value) : 0);
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json',
    },
  });
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return json({ success: false, error: 'Method not allowed' }, 405);
  }

  try {
    const smtpHost = Deno.env.get('SMTP_HOST');
    const smtpPortRaw = Deno.env.get('SMTP_PORT') || '587';
    const smtpUser = Deno.env.get('SMTP_USER');
    const smtpPass = Deno.env.get('SMTP_PASS');
    const smtpFrom = Deno.env.get('SMTP_FROM') || 'Nuvetia B2B <orders@nuvetia.al>';
    const recipients = REQUIRED_RECIPIENTS;

    if (!smtpHost || !smtpUser || !smtpPass) {
      return json(
        {
          success: false,
          error: 'SMTP credentials are missing. Configure SMTP_HOST, SMTP_USER, SMTP_PASS.',
        },
        500,
      );
    }

    const smtpPort = Number(smtpPortRaw);
    if (!Number.isFinite(smtpPort)) {
      return json({ success: false, error: 'SMTP_PORT is invalid.' }, 500);
    }

    const payload = await req.json();
    const orderId = String(payload?.orderId || '').trim();
    const customerName = String(payload?.customerName || '').trim() || 'Customer';
    const customerEmail = String(payload?.customerEmail || '').trim();
    const customerPhone = payload?.customerPhone ? String(payload.customerPhone) : '';
    const customerAddress = payload?.customerAddress ? String(payload.customerAddress) : '';
    const status = String(payload?.status || 'pending');
    const totalAmount = Number(payload?.totalAmount || 0);
    const items = Array.isArray(payload?.items) ? payload.items : [];
    const orderDate = payload?.orderDate ? new Date(payload.orderDate) : new Date();

    if (!orderId) {
      return json({ success: false, error: 'Missing orderId in request payload.' }, 400);
    }

    const itemRows = items
      .map((item: any) => {
        const productName = String(item?.productName || 'Item');
        const quantity = Number(item?.quantity || 0);
        const price = Number(item?.price || 0);
        const subtotal = Number(item?.subtotal || quantity * price);
        return `- ${productName} x${quantity} @ ${formatCurrencyALL(price)} = ${formatCurrencyALL(subtotal)}`;
      })
      .join('\n');

    const htmlRows = items
      .map((item: any) => {
        const productName = String(item?.productName || 'Item');
        const quantity = Number(item?.quantity || 0);
        const price = Number(item?.price || 0);
        const subtotal = Number(item?.subtotal || quantity * price);
        return `
          <tr>
            <td style="padding:8px;border-bottom:1px solid #e5e7eb;">${productName}</td>
            <td style="padding:8px;border-bottom:1px solid #e5e7eb;">${quantity}</td>
            <td style="padding:8px;border-bottom:1px solid #e5e7eb;">${formatCurrencyALL(price)}</td>
            <td style="padding:8px;border-bottom:1px solid #e5e7eb;">${formatCurrencyALL(subtotal)}</td>
          </tr>
        `;
      })
      .join('');

    const subject = `New Order #${orderId} - ${customerName}`;
    const text = `NEW ORDER #${orderId}
Status: ${status}
Date: ${orderDate.toLocaleString('sq-AL')}
Customer: ${customerName}
Email: ${customerEmail || '-'}
${customerPhone ? `Phone: ${customerPhone}` : ''}
${customerAddress ? `Address: ${customerAddress}` : ''}

Items:
${itemRows || '- No items provided -'}

TOTAL: ${formatCurrencyALL(totalAmount)}
`;

    const html = `
      <div style="font-family:Arial,sans-serif;max-width:640px;margin:0 auto;">
        <h2 style="margin:0 0 8px;">New Order #${orderId}</h2>
        <p style="margin:0 0 4px;"><strong>Status:</strong> ${status}</p>
        <p style="margin:0 0 4px;"><strong>Date:</strong> ${orderDate.toLocaleString('sq-AL')}</p>
        <p style="margin:0 0 4px;"><strong>Customer:</strong> ${customerName}</p>
        <p style="margin:0 0 4px;"><strong>Email:</strong> ${customerEmail || '-'}</p>
        ${customerPhone ? `<p style="margin:0 0 4px;"><strong>Phone:</strong> ${customerPhone}</p>` : ''}
        ${customerAddress ? `<p style="margin:0 0 12px;"><strong>Address:</strong> ${customerAddress}</p>` : ''}
        <table style="width:100%;border-collapse:collapse;margin-top:10px;">
          <thead>
            <tr style="background:#f8fafc;">
              <th style="text-align:left;padding:8px;border-bottom:1px solid #e5e7eb;">Product</th>
              <th style="text-align:left;padding:8px;border-bottom:1px solid #e5e7eb;">Qty</th>
              <th style="text-align:left;padding:8px;border-bottom:1px solid #e5e7eb;">Price</th>
              <th style="text-align:left;padding:8px;border-bottom:1px solid #e5e7eb;">Subtotal</th>
            </tr>
          </thead>
          <tbody>
            ${htmlRows || '<tr><td colspan="4" style="padding:8px;">No items provided.</td></tr>'}
          </tbody>
        </table>
        <p style="margin-top:14px;font-size:16px;"><strong>Total: ${formatCurrencyALL(totalAmount)}</strong></p>
      </div>
    `;

    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: smtpPort === 465,
      auth: {
        user: smtpUser,
        pass: smtpPass,
      },
    });

    const info = await transporter.sendMail({
      from: smtpFrom,
      to: recipients,
      subject,
      text,
      html,
    });

    return json({ success: true, messageId: info?.messageId || null, recipients });
  } catch (error) {
    return json(
      {
        success: false,
        error: error?.message || 'Unknown SMTP error',
      },
      500,
    );
  }
});
