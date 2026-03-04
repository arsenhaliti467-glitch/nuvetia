import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Page, User } from '../types';
import { supabase } from '../lib/supabase';
import {
  fetchUserNotifications,
  markAllNotificationsAsRead,
  markNotificationAsRead,
  type UserNotification,
} from '../lib/notifications';

interface NotificationsProps {
  onNavigate: (page: Page) => void;
  user?: User;
}

function formatTime(isoDate: string): string {
  const date = new Date(isoDate);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const minute = 60 * 1000;
  const hour = 60 * minute;
  const day = 24 * hour;

  if (diffMs < minute) return 'Tani';
  if (diffMs < hour) return `Para ${Math.floor(diffMs / minute)} min`;
  if (diffMs < day) return `Para ${Math.floor(diffMs / hour)} ore`;
  return date.toLocaleDateString();
}

const visualByType: Record<string, { icon: string; color: string }> = {
  order: { icon: 'receipt_long', color: 'text-emerald-600 bg-emerald-50' },
  inventory: { icon: 'inventory_2', color: 'text-amber-600 bg-amber-50' },
  promotion: { icon: 'local_offer', color: 'text-primary bg-primary/10' },
  system: { icon: 'info', color: 'text-slate-600 bg-slate-100' },
};

const Notifications: React.FC<NotificationsProps> = ({ onNavigate, user }) => {
  const [notifications, setNotifications] = useState<UserNotification[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeUserId, setActiveUserId] = useState<string | null>(user?.id || null);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.is_read).length,
    [notifications]
  );

  const resolveActiveUserId = useCallback(async (): Promise<string | null> => {
    if (user?.id) return user.id;
    const { data, error: authError } = await supabase.auth.getUser();
    if (authError) throw authError;
    return data.user?.id || null;
  }, [user?.id]);

  const loadNotifications = useCallback(async (showLoader: boolean = true) => {
    if (showLoader) setIsLoading(true);
    setError(null);

    try {
      const userId = await resolveActiveUserId();
      setActiveUserId(userId);

      if (!userId) {
        setNotifications([]);
        setError('Duhet te jeni te kycur per te pare njoftimet.');
        return;
      }

      const rows = await fetchUserNotifications(userId, 200);
      setNotifications(rows);
    } catch (err: any) {
      console.error('Error loading notifications:', err);
      setError(err?.message || 'Deshtoi ngarkimi i njoftimeve.');
    } finally {
      if (showLoader) setIsLoading(false);
    }
  }, [resolveActiveUserId]);

  useEffect(() => {
    let mounted = true;
    let channel: ReturnType<typeof supabase.channel> | null = null;

    const setup = async () => {
      await loadNotifications();
      if (!mounted) return;

      const userId = user?.id || (await resolveActiveUserId());
      if (!mounted || !userId) return;

      channel = supabase
        .channel(`user-notifications-${userId}`)
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` },
          () => {
            void loadNotifications(false);
          }
        )
        .subscribe();
    };

    void setup();

    return () => {
      mounted = false;
      if (channel) void supabase.removeChannel(channel);
    };
  }, [loadNotifications, resolveActiveUserId, user?.id]);

  const handleMarkAllRead = async () => {
    if (!activeUserId || unreadCount === 0) return;
    try {
      await markAllNotificationsAsRead(activeUserId);
      await loadNotifications(false);
    } catch (err: any) {
      setError(err?.message || 'Deshtoi markimi i njoftimeve si te lexuara.');
    }
  };

  const handleMarkRead = async (notification: UserNotification) => {
    if (!activeUserId || notification.is_read) return;
    try {
      await markNotificationAsRead(notification.id, activeUserId);
      setNotifications((prev) =>
        prev.map((n) =>
          n.id === notification.id
            ? { ...n, is_read: true, read_at: new Date().toISOString() }
            : n
        )
      );
    } catch (err) {
      console.warn('Failed to mark notification as read:', err);
    }
  };

  const orderRoute = user?.role === 'ADMIN' ? Page.ADMIN_MERCHANTS : Page.MY_ORDERS;

  return (
    <div className="flex-1 bg-slate-50 py-8 px-4 md:px-10">
      <div className="max-w-[900px] mx-auto space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div className="flex flex-col">
            <h1 className="text-slate-900 text-3xl font-bold leading-none tracking-tight">Njoftimet</h1>
            <p className="text-slate-500 text-sm font-medium mt-1">Aktivitetet e fundit te llogarise suaj.</p>
          </div>
          <button
            onClick={handleMarkAllRead}
            disabled={unreadCount === 0 || isLoading}
            className="text-xs font-semibold text-primary hover:underline uppercase tracking-widest disabled:text-slate-400 disabled:no-underline focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2"
            aria-label="Marko te gjitha si te lexuara"
          >
            Marko te gjitha si te lexuara
          </button>
        </div>

        {error && (
          <div className="p-4 rounded-lg border border-red-200 bg-red-50 text-red-600 text-sm font-semibold">
            {error}
          </div>
        )}

        <div className="bg-white rounded-lg border border-slate-200 shadow-sm divide-y divide-slate-50">
          {isLoading ? (
            <div className="p-10 text-center text-slate-500 font-medium">Duke ngarkuar njoftimet...</div>
          ) : notifications.length === 0 ? (
            <div className="p-10 text-center">
              <div className="size-14 rounded-full bg-slate-100 mx-auto mb-4 flex items-center justify-center text-slate-400">
                <span className="material-symbols-outlined text-3xl">notifications</span>
              </div>
              <p className="text-sm font-medium text-slate-700">Nuk ka njoftime per momentin.</p>
            </div>
          ) : (
            notifications.map((n) => {
              const visual = visualByType[n.type] || visualByType.system;
              return (
                <div
                  key={n.id}
                  className={`p-6 flex gap-4 transition-colors hover:bg-slate-50/50 ${n.is_read ? '' : 'bg-primary/5 border-l-4 border-l-primary'}`}
                  onClick={() => void handleMarkRead(n)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') void handleMarkRead(n); }}
                  aria-label={`Njoftim: ${n.title}`}
                >
                  <div className={`size-12 rounded-lg flex items-center justify-center shrink-0 ${visual.color}`}>
                    <span className="material-symbols-outlined">{visual.icon}</span>
                  </div>
                  <div className="flex-1">
                    <div className="flex justify-between items-start mb-1 gap-4">
                      <h4 className="text-sm font-bold text-slate-900">{n.title}</h4>
                      <span className="text-[10px] font-medium text-slate-400 uppercase tracking-tight whitespace-nowrap">
                        {formatTime(n.created_at)}
                      </span>
                    </div>
                    <p className="text-sm text-slate-500 leading-relaxed">{n.message}</p>
                    {n.type === 'order' && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onNavigate(orderRoute);
                        }}
                        className="mt-3 text-xs font-semibold text-primary hover:underline flex items-center gap-1 focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-1"
                        aria-label="Shiko porosite"
                      >
                        Shiko Porosite
                        <span className="material-symbols-outlined text-sm">arrow_right_alt</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};

export default Notifications;
