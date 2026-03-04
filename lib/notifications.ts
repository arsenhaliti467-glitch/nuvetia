import { supabase } from './supabase';
import type { NotificationType } from '../types/supabase';

export interface UserNotification {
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

export async function fetchUserNotifications(userId: string, limit: number = 100): Promise<UserNotification[]> {
  const { data, error } = await supabase
    .from('notifications')
    .select('id,user_id,type,title,message,data,is_read,read_at,created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) throw error;
  return (data || []) as UserNotification[];
}

export async function markNotificationAsRead(notificationId: string, userId: string): Promise<void> {
  const { error } = await supabase
    .from('notifications')
    .update({
      is_read: true,
      read_at: new Date().toISOString(),
    })
    .eq('id', notificationId)
    .eq('user_id', userId);

  if (error) throw error;
}

export async function markAllNotificationsAsRead(userId: string): Promise<void> {
  const { error } = await supabase
    .from('notifications')
    .update({
      is_read: true,
      read_at: new Date().toISOString(),
    })
    .eq('user_id', userId)
    .eq('is_read', false);

  if (error) throw error;
}

export async function createUserNotification(input: {
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  data?: Record<string, unknown> | null;
}): Promise<void> {
  const { error } = await supabase.from('notifications').insert({
    user_id: input.userId,
    type: input.type,
    title: input.title,
    message: input.message,
    data: input.data ?? null,
    is_read: false,
    read_at: null,
  });

  if (error) throw error;
}

export async function createUserNotificationSafe(input: {
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  data?: Record<string, unknown> | null;
}): Promise<void> {
  try {
    await createUserNotification(input);
  } catch (err) {
    console.warn('[Notifications] Failed to create user notification:', err);
  }
}

export async function notifyAdmins(input: {
  type: NotificationType;
  title: string;
  message: string;
  data?: Record<string, unknown> | null;
}): Promise<void> {
  const { error } = await supabase.rpc('notify_admins', {
    p_type: input.type,
    p_title: input.title,
    p_message: input.message,
    p_data: input.data ?? null,
  });

  if (error) throw error;
}

export async function notifyAdminsSafe(input: {
  type: NotificationType;
  title: string;
  message: string;
  data?: Record<string, unknown> | null;
}): Promise<void> {
  try {
    await notifyAdmins(input);
  } catch (err) {
    console.warn('[Notifications] Failed to notify admins:', err);
  }
}
