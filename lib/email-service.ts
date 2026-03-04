import { Resend } from 'resend';
import { OrderNotificationData, NewAccountNotificationData, EmailResult } from '../types/email';
import { generateOrderConfirmationEmail, generateNewAccountNotificationEmail } from './email-templates';
import { supabase } from './supabase';

const DEFAULT_ORDER_NOTIFICATION_EMAILS = [
  'arsenhaliti27@gmail.com',
  'kleidishala2@gmail.com',
];

const DEFAULT_NEW_ACCOUNT_NOTIFICATION_EMAILS = [...DEFAULT_ORDER_NOTIFICATION_EMAILS];

function parseEmailList(raw: string | undefined, fallback: string[]): string[] {
  if (!raw || !raw.trim()) return fallback;

  const parsed = raw
    .split(',')
    .map((email) => email.trim())
    .filter(Boolean);

  return parsed.length > 0 ? Array.from(new Set(parsed)) : fallback;
}

function mergeUniqueEmails(...lists: string[][]): string[] {
  const normalized = lists
    .flat()
    .map((email) => String(email || '').trim().toLowerCase())
    .filter(Boolean);

  return Array.from(new Set(normalized));
}

const ORDER_NOTIFICATION_EMAILS = mergeUniqueEmails(
  DEFAULT_ORDER_NOTIFICATION_EMAILS,
  parseEmailList(import.meta.env.VITE_ORDER_NOTIFICATION_EMAILS, [])
);

const NEW_ACCOUNT_NOTIFICATION_EMAILS = parseEmailList(
  import.meta.env.VITE_NEW_ACCOUNT_NOTIFICATION_EMAILS,
  DEFAULT_NEW_ACCOUNT_NOTIFICATION_EMAILS
);

const RESEND_API_KEY = import.meta.env.VITE_RESEND_API_KEY as string | undefined;
const RESEND_FROM_EMAIL = (import.meta.env.VITE_RESEND_FROM_EMAIL as string | undefined) || 'Nuvetia B2B <orders@nuvetia.al>';
const SMTP_ORDER_FUNCTION_NAME = (import.meta.env.VITE_SUPABASE_SMTP_ORDER_FUNCTION as string | undefined) || 'send-order-smtp';

function hasValidResendKey(apiKey: string | undefined): boolean {
  if (!apiKey || !apiKey.trim()) return false;
  const normalized = apiKey.trim().toLowerCase();
  if (normalized.includes('placeholder') || normalized.includes('your_resend_api_key_here')) return false;
  return true;
}

// Initialize Resend client
const resend = new Resend(RESEND_API_KEY || '');

async function sendOrderNotificationViaSmtpFunction(
  orderData: OrderNotificationData
): Promise<EmailResult> {
  try {
    const { data, error } = await supabase.functions.invoke(SMTP_ORDER_FUNCTION_NAME, {
      body: orderData,
    });

    if (error) {
      return { success: false, error: error.message || 'SMTP function invocation failed' };
    }

    const asRecord = (data && typeof data === 'object') ? (data as Record<string, unknown>) : null;
    if (asRecord?.success === false) {
      return {
        success: false,
        error: String(asRecord.error || 'SMTP function returned failure'),
      };
    }

    return {
      success: true,
      messageId: typeof asRecord?.messageId === 'string' ? asRecord.messageId : undefined,
    };
  } catch (error: any) {
    return { success: false, error: error?.message || 'SMTP function error' };
  }
}

/**
 * Sends an order notification email to the distribution list.
 * This function is non-blocking - errors are logged but don't throw.
 */
export async function sendOrderNotificationEmail(
  orderData: OrderNotificationData
): Promise<EmailResult> {
  try {
    // Check if Resend API key is configured
    if (!hasValidResendKey(RESEND_API_KEY)) {
      console.warn('[Email Service] VITE_RESEND_API_KEY not configured. Skipping email notification.');
      return { success: false, error: 'Email service not configured' };
    }

    // Generate email content
    const { subject, html, text } = generateOrderConfirmationEmail(orderData);

    console.log('[Email Service] Sending order notification to distribution list...');

    // Send email to all recipients
    const { data, error } = await resend.emails.send({
      from: RESEND_FROM_EMAIL,
      to: ORDER_NOTIFICATION_EMAILS,
      subject: subject,
      html: html,
      text: text,
    });

    if (error) {
      console.error('[Email Service] Failed to send email:', error);
      return { success: false, error: error.message };
    }

    console.log('[Email Service] Email sent successfully:', data);
    return { success: true, messageId: data?.id };
  } catch (error: any) {
    console.error('[Email Service] Unexpected error sending email:', error);
    return { success: false, error: error.message || 'Unknown error' };
  }
}

/**
 * Sends order notification with non-blocking error handling.
 * This function never throws - it always returns a result.
 */
export async function sendOrderNotificationSafe(
  orderData: OrderNotificationData
): Promise<void> {
  try {
    const smtpResult = await sendOrderNotificationViaSmtpFunction(orderData);
    if (smtpResult.success) {
      console.log('[Email Service] SMTP notification sent successfully:', smtpResult.messageId || 'ok');
      return;
    }

    console.warn('[Email Service] SMTP notification failed, falling back to Resend:', smtpResult.error);

    const result = await sendOrderNotificationEmail(orderData);
    
    if (!result.success) {
      console.warn('[Email Service] Order notification failed (non-blocking):', result.error);
    }
  } catch (error) {
    // This should never happen due to try-catch in sendOrderNotificationEmail,
    // but we add this as a safety net
    console.error('[Email Service] Unexpected error in sendOrderNotificationSafe:', error);
  }
}

export async function sendNewAccountNotificationEmail(
  accountData: NewAccountNotificationData
): Promise<EmailResult> {
  try {
    if (!hasValidResendKey(RESEND_API_KEY)) {
      console.warn('[Email Service] VITE_RESEND_API_KEY not configured. Skipping new account email notification.');
      return { success: false, error: 'Email service not configured' };
    }

    const { subject, html, text } = generateNewAccountNotificationEmail(accountData);

    const { data, error } = await resend.emails.send({
      from: RESEND_FROM_EMAIL,
      to: NEW_ACCOUNT_NOTIFICATION_EMAILS,
      subject,
      html,
      text,
    });

    if (error) {
      console.error('[Email Service] Failed to send new account email:', error);
      return { success: false, error: error.message };
    }

    console.log('[Email Service] New account email sent successfully:', data);
    return { success: true, messageId: data?.id };
  } catch (error: any) {
    console.error('[Email Service] Unexpected error sending new account email:', error);
    return { success: false, error: error.message || 'Unknown error' };
  }
}

export async function sendNewAccountNotificationSafe(
  accountData: NewAccountNotificationData
): Promise<void> {
  try {
    const result = await sendNewAccountNotificationEmail(accountData);
    if (!result.success) {
      console.warn('[Email Service] New account notification failed (non-blocking):', result.error);
    }
  } catch (error) {
    console.error('[Email Service] Unexpected error in sendNewAccountNotificationSafe:', error);
  }
}
