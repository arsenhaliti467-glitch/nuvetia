import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import { removeProductQuantity } from '../lib/products';
import { notifyAdminsSafe } from '../lib/notifications';
import type { LocationType } from '../types/supabase';

interface OrderItemRow {
  id: string;
  product_id: string | null;
  product_name: string | null;
  quantity: number;
  unit_price: number;
  subtotal: number;
}

interface AdminOrderRow {
  id: string;
  order_number: string;
  customer_name: string | null;
  customer_email: string | null;
  customer_phone: string | null;
  user?:
    | {
        first_name: string | null;
        last_name: string | null;
        email: string | null;
      }
    | Array<{
        first_name: string | null;
        last_name: string | null;
        email: string | null;
      }>
    | null;
  status: string;
  payment_status: string;
  total_amount: number;
  ordered_at: string | null;
  created_at: string;
  order_items: OrderItemRow[];
}

const readOrderUser = (order: AdminOrderRow) => {
  if (!order.user) return null;
  return Array.isArray(order.user) ? order.user[0] || null : order.user;
};

const getOrderCustomerName = (order: AdminOrderRow): string => {
  const rawName = String(order.customer_name || '').trim();
  const user = readOrderUser(order);
  const fullName = `${String(user?.first_name || '').trim()} ${String(user?.last_name || '').trim()}`.trim();

  if (rawName && !rawName.includes('@')) return rawName;
  if (fullName) return fullName;
  if (rawName) return rawName;
  return 'Pa emer mbiemer';
};

const getOrderCustomerEmail = (order: AdminOrderRow): string => {
  const email = String(order.customer_email || '').trim();
  if (email) return email;
  const user = readOrderUser(order);
  const userEmail = String(user?.email || '').trim();
  return userEmail || '-';
};

const getOrderCustomerPhone = (order: AdminOrderRow): string => {
  const phone = String(order.customer_phone || '').trim();
  return phone || '-';
};

const statusStyle: Record<string, string> = {
  pending: 'text-amber-700 bg-amber-100',
  confirmed: 'text-blue-700 bg-blue-100',
  processing: 'text-indigo-700 bg-indigo-100',
  shipped: 'text-sky-700 bg-sky-100',
  delivered: 'text-emerald-700 bg-emerald-100',
  cancelled: 'text-red-700 bg-red-100',
  refunded: 'text-slate-700 bg-slate-200',
};

const paymentStyle: Record<string, string> = {
  pending: 'text-amber-700 bg-amber-100',
  paid: 'text-emerald-700 bg-emerald-100',
  failed: 'text-red-700 bg-red-100',
  refunded: 'text-slate-700 bg-slate-200',
};

const AdminMerchants: React.FC = () => {
  const [orders, setOrders] = useState<AdminOrderRow[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<AdminOrderRow | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [clientFilter, setClientFilter] = useState('all');
  const [dayFilter, setDayFilter] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionLoadingOrderId, setActionLoadingOrderId] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  const toUiError = (err: any, fallback: string): string => {
    const message = String(err?.message || fallback);
    if (message.toLowerCase().includes('jwt') || message.toLowerCase().includes('auth')) {
      return 'Sesioni ka skaduar. Ju lutem kycuni perseri.';
    }
    if (message.toLowerCase().includes('permission denied') || message.toLowerCase().includes('row-level security')) {
      return 'Llogaria nuk ka leje per kete veprim ne Supabase.';
    }
    return message;
  };

  const buildInventoryPlanForOrder = async (order: AdminOrderRow) => {
    const itemsToDeduct = (order.order_items || [])
      .filter((item) => item.product_id && Number(item.quantity || 0) > 0)
      .map((item) => ({
        productId: String(item.product_id),
        productName: item.product_name || 'Produkt',
        quantity: Number(item.quantity || 0),
      }));

    if (itemsToDeduct.length === 0) {
      return [] as Array<{
        productId: string;
        productName: string;
        allocations: Array<{ locationType: LocationType; locationId: string; quantity: number }>;
      }>;
    }

    const productIds = Array.from(new Set(itemsToDeduct.map((item) => item.productId)));
    const { data: inventoryRows, error: inventoryError } = await supabase
      .from('inventory')
      .select('product_id,location_type,warehouse_id,store_id,quantity_available')
      .in('product_id', productIds);

    if (inventoryError) throw inventoryError;

    const locationMapByProduct = new Map<
      string,
      Map<string, { locationType: LocationType; locationId: string; quantity: number }>
    >();

    (inventoryRows || []).forEach((row: any) => {
      const productId = String(row.product_id || '');
      if (!productId) return;

      const quantity = Number(row.quantity_available || 0);
      if (quantity <= 0) return;

      const locationType = row.location_type as LocationType;
      const locationId =
        locationType === 'warehouse'
          ? String(row.warehouse_id || '')
          : String(row.store_id || '');

      if (!locationId) return;

      if (!locationMapByProduct.has(productId)) {
        locationMapByProduct.set(productId, new Map());
      }

      const key = `${locationType}:${locationId}`;
      const current = locationMapByProduct.get(productId)!.get(key);
      if (current) {
        current.quantity += quantity;
      } else {
        locationMapByProduct.get(productId)!.set(key, { locationType, locationId, quantity });
      }
    });

    const plan: Array<{
      productId: string;
      productName: string;
      allocations: Array<{ locationType: LocationType; locationId: string; quantity: number }>;
    }> = [];

    for (const item of itemsToDeduct) {
      const sourceLocations = Array.from(locationMapByProduct.get(item.productId)?.values() || []).sort((a, b) => {
        if (a.locationType !== b.locationType) return a.locationType === 'warehouse' ? -1 : 1;
        return b.quantity - a.quantity;
      });

      const totalAvailable = sourceLocations.reduce((sum, loc) => sum + loc.quantity, 0);
      if (totalAvailable < item.quantity) {
        throw new Error(
          `Stoku i pamjaftueshem per "${item.productName}". Kerkuar: ${item.quantity}, ne dispozicion: ${totalAvailable}.`
        );
      }

      let remaining = item.quantity;
      const allocations: Array<{ locationType: LocationType; locationId: string; quantity: number }> = [];

      for (const location of sourceLocations) {
        if (remaining <= 0) break;
        const take = Math.min(remaining, location.quantity);
        if (take <= 0) continue;
        allocations.push({
          locationType: location.locationType,
          locationId: location.locationId,
          quantity: take,
        });
        location.quantity -= take;
        remaining -= take;
      }

      plan.push({
        productId: item.productId,
        productName: item.productName,
        allocations,
      });
    }

    return plan;
  };

  const approveOrder = async (order: AdminOrderRow) => {
    setActionLoadingOrderId(order.id);
    setActionMessage(null);
    setError(null);
    try {
      if (order.status !== 'pending') {
        setActionMessage('Porosia nuk eshte ne status pending.');
        return;
      }

      const now = new Date().toISOString();
      const { error: updateError } = await supabase
        .from('orders')
        .update({
          status: 'confirmed',
          confirmed_at: now,
          updated_at: now,
        })
        .eq('id', order.id);

      if (updateError) throw updateError;

      setActionMessage(`Porosia ${order.order_number} u aprovua.`);
      await fetchOrders(false);
      if (selectedOrder?.id === order.id) {
        setSelectedOrder({ ...selectedOrder, status: 'confirmed' });
      }
    } catch (err: any) {
      console.error('Error approving order:', err);
      setError(toUiError(err, 'Deshtoi aprovimi i porosise.'));
    } finally {
      setActionLoadingOrderId(null);
    }
  };

  const updateOrderPaymentStatus = async (order: AdminOrderRow, isPaid: boolean) => {
    setActionLoadingOrderId(order.id);
    setActionMessage(null);
    setError(null);
    try {
      const now = new Date().toISOString();
      const nextPaymentStatus = isPaid ? 'paid' : 'pending';
      const { error: updateError } = await supabase
        .from('orders')
        .update({
          payment_status: nextPaymentStatus,
          updated_at: now,
        })
        .eq('id', order.id);

      if (updateError) throw updateError;

      setActionMessage(
        isPaid
          ? `Pagesa u konfirmua per porosine ${order.order_number}.`
          : `Pagesa u rikthye ne pending per porosine ${order.order_number}.`
      );
      await fetchOrders(false);
      if (selectedOrder?.id === order.id) {
        setSelectedOrder({ ...selectedOrder, payment_status: nextPaymentStatus });
      }
    } catch (err: any) {
      console.error('Error updating payment status:', err);
      setError(toUiError(err, 'Deshtoi perditesimi i statusit te pageses.'));
    } finally {
      setActionLoadingOrderId(null);
    }
  };

  const approveDelivery = async (order: AdminOrderRow) => {
    setActionLoadingOrderId(order.id);
    setActionMessage(null);
    setError(null);
    try {
      if (!['confirmed', 'processing', 'shipped'].includes(order.status)) {
        setActionMessage('Porosia duhet te jete e aprovuar para dorezimit.');
        return;
      }
      if (order.payment_status !== 'paid') {
        setActionMessage('Konfirmo pagesen si "paid" para aprovimit te dorezimit.');
        return;
      }

      const { data: latestOrder, error: latestOrderError } = await supabase
        .from('orders')
        .select(`
          id,
          order_number,
          customer_name,
          customer_email,
          customer_phone,
          user:users(
            first_name,
            last_name,
            email
          ),
          status,
          payment_status,
          total_amount,
          ordered_at,
          created_at,
          order_items (
            id,
            product_id,
            product_name,
            quantity,
            unit_price,
            subtotal
          )
        `)
        .eq('id', order.id)
        .single();

      if (latestOrderError) throw latestOrderError;

      const orderToDeliver = latestOrder as AdminOrderRow;
      if (orderToDeliver.status === 'delivered') {
        setActionMessage('Kjo porosi eshte dorezuar me pare.');
        return;
      }
      if (['cancelled', 'refunded'].includes(orderToDeliver.status)) {
        throw new Error('Porosia e anuluar/rimbursuar nuk mund te dorezohet.');
      }

      const inventoryPlan = await buildInventoryPlanForOrder(orderToDeliver);
      const { data: authData } = await supabase.auth.getUser();
      const adminUserId = authData.user?.id;

      for (const itemPlan of inventoryPlan) {
        for (const allocation of itemPlan.allocations) {
          await removeProductQuantity(
            itemPlan.productId,
            allocation.locationType,
            allocation.locationId,
            allocation.quantity,
            `Auto-deduction nga porosia ${orderToDeliver.order_number || orderToDeliver.id} (dorezuar)`,
            adminUserId
          );
        }
      }

      const now = new Date().toISOString();
      const { error: updateError } = await supabase
        .from('orders')
        .update({
          status: 'delivered',
          delivered_at: now,
          updated_at: now,
        })
        .eq('id', order.id);

      if (updateError) throw updateError;

      const deliveredOrderNumber = orderToDeliver.order_number || orderToDeliver.id;
      const deliveredCustomerName = getOrderCustomerName(orderToDeliver);
      void notifyAdminsSafe({
        type: 'order',
        title: 'Porosi e dorezuar',
        message: `Porosia ${deliveredOrderNumber} u dorezua per ${deliveredCustomerName}.`,
        data: {
          action: 'order_delivered',
          order_id: orderToDeliver.id,
          order_number: orderToDeliver.order_number || null,
          customer_name: deliveredCustomerName,
          customer_email: getOrderCustomerEmail(orderToDeliver),
          total_amount: Number(orderToDeliver.total_amount || 0),
          delivered_at: now,
        },
      });

      setActionMessage(`Dorezimi u aprovua dhe stoku u zbrit per porosine ${order.order_number}.`);
      await fetchOrders(false);
      if (selectedOrder?.id === order.id) {
        setSelectedOrder({ ...selectedOrder, status: 'delivered' });
      }
    } catch (err: any) {
      console.error('Error approving delivery:', err);
      setError(toUiError(err, 'Deshtoi aprovimi i dorezimit.'));
    } finally {
      setActionLoadingOrderId(null);
    }
  };

  const fetchOrders = useCallback(async (showLoader: boolean = true) => {
    if (showLoader) setIsLoading(true);
    setError(null);

    try {
      const { data, error: fetchError } = await supabase
        .from('orders')
        .select(`
          id,
          order_number,
          customer_name,
          customer_email,
          customer_phone,
          user:users(
            first_name,
            last_name,
            email
          ),
          status,
          payment_status,
          total_amount,
          ordered_at,
          created_at,
          order_items (
            id,
            product_id,
            product_name,
            quantity,
            unit_price,
            subtotal
          )
        `)
        .order('ordered_at', { ascending: false })
        .limit(1000);

      if (fetchError) throw fetchError;
      setOrders((data || []) as AdminOrderRow[]);
    } catch (err) {
      console.error('Error fetching orders:', err);
      setError(toUiError(err, 'Deshtoi ngarkimi i porosive.'));
    } finally {
      if (showLoader) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchOrders();
  }, [fetchOrders]);

  useEffect(() => {
    const channel = supabase
      .channel('admin-all-orders')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => {
        void fetchOrders(false);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'order_items' }, () => {
        void fetchOrders(false);
      })
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [fetchOrders]);

  const clientOptions = useMemo(() => {
    const names = orders
      .map((order) => getOrderCustomerName(order).trim())
      .filter((name) => name.length > 0);
    const uniqueNames = Array.from(new Set(names)) as string[];
    return uniqueNames.sort((a, b) => a.localeCompare(b, 'sq-AL', { sensitivity: 'base' }));
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return orders.filter((order) => {
      const customerNameRaw = getOrderCustomerName(order);
      const customerName = customerNameRaw.toLowerCase();
      const customerEmail = getOrderCustomerEmail(order).toLowerCase();
      const customerPhone = getOrderCustomerPhone(order).toLowerCase();
      const orderDate = new Date(order.ordered_at || order.created_at);
      const orderDay = Number.isNaN(orderDate.getTime())
        ? ''
        : `${orderDate.getFullYear()}-${String(orderDate.getMonth() + 1).padStart(2, '0')}-${String(orderDate.getDate()).padStart(2, '0')}`;
      const matchesSearch =
        !term ||
        (order.order_number || '').toLowerCase().includes(term) ||
        customerName.includes(term) ||
        customerEmail.includes(term) ||
        customerPhone.includes(term);

      const matchesClient = clientFilter === 'all' || customerNameRaw === clientFilter;
      const matchesDay = !dayFilter || (!!orderDay && orderDay === dayFilter);
      return matchesSearch && matchesClient && matchesDay;
    });
  }, [orders, searchTerm, clientFilter, dayFilter]);

  const stats = useMemo(() => {
    const totalOrders = orders.length;
    const activeOrders = orders.filter((o) => ['pending', 'confirmed', 'processing', 'shipped'].includes(o.status)).length;
    const deliveredOrders = orders.filter((o) => o.status === 'delivered').length;
    const totalRevenue = orders.reduce((sum, o) => sum + Number(o.total_amount || 0), 0);

    return { totalOrders, activeOrders, deliveredOrders, totalRevenue };
  }, [orders]);

  const filteredRevenue = useMemo(
    () => filteredOrders.reduce((sum, o) => sum + Number(o.total_amount || 0), 0),
    [filteredOrders]
  );

  const pendingApprovals = useMemo(
    () => orders.filter((order) => order.status === 'pending').length,
    [orders]
  );

  const exportToCSV = () => {
    const headers = [
      'Order Number',
      'Klienti',
      'Email',
      'Phone',
      'Status',
      'Payment',
      'Items',
      'Total (Lek)',
      'Date',
    ];

    const rows = filteredOrders.map((order) => [
      order.order_number || '',
      getOrderCustomerName(order),
      getOrderCustomerEmail(order),
      getOrderCustomerPhone(order),
      order.status || '',
      order.payment_status || '',
      String(order.order_items?.length || 0),
      String(Number(order.total_amount || 0).toFixed(2)),
      order.ordered_at || order.created_at,
    ]);

    const csvContent = [
      headers.join(','),
      ...rows.map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')),
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Porosite_e_Klienteve_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex-1 relative overflow-hidden bg-slate-50 text-slate-800 animate-in fade-in duration-300">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -top-24 -left-16 size-[320px] rounded-full bg-sky-500/10 blur-3xl" />
        <div className="absolute top-[24%] -right-20 size-[320px] rounded-full bg-indigo-500/10 blur-3xl" />
        <div className="absolute -bottom-24 left-[34%] size-[280px] rounded-full bg-cyan-500/10 blur-3xl" />
      </div>

      <div className="relative max-w-[1700px] mx-auto py-6 md:py-8 px-4 md:px-8 lg:px-10 space-y-6">
        <section className="relative overflow-hidden rounded-[30px] border border-slate-200 bg-gradient-to-br from-white via-slate-50 to-slate-50 p-6 md:p-8 shadow-sm">
          <div className="absolute -top-20 right-8 size-44 rounded-full bg-sky-500/10 blur-3xl" />
          <div className="absolute -bottom-24 -left-12 size-60 rounded-full bg-indigo-500/10 blur-3xl" />

          <div className="relative z-10 flex flex-col xl:flex-row xl:items-end justify-between gap-6">
            <div className="space-y-3 max-w-3xl">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-sky-300/50 bg-sky-50 text-sky-700 text-[10px] font-semibold uppercase tracking-widest">
                <span className="material-symbols-outlined !text-sm">receipt_long</span>
                Menaxhimi i Porosive
              </div>
              <h1 className="text-3xl md:text-5xl font-bold tracking-tight leading-tight">Qendra e Porosive</h1>
              <p className="text-slate-600 text-sm md:text-base">
                Shikoni, filtroni dhe menaxhoni te gjitha porosite e klienteve ne nje panel te vetem.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white border border-slate-200 text-[11px] font-semibold text-slate-800">
                  <span className="size-2 rounded-full bg-sky-300 animate-pulse" />
                  {filteredOrders.length} te shfaqura
                </span>
                <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white border border-slate-200 text-[11px] font-semibold text-slate-800">
                  <span className="material-symbols-outlined !text-sm">schedule</span>
                  {pendingApprovals} ne pritje aprovimi
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={exportToCSV}
                aria-label="Eksporto porosite ne CSV"
                className="inline-flex items-center gap-2 h-11 px-5 rounded-xl bg-white border border-slate-200 text-slate-600 text-xs font-semibold uppercase tracking-widest hover:text-primary hover:border-primary transition-all focus:outline-none focus:ring-2 focus:ring-primary"
              >
                <span className="material-symbols-outlined text-lg">download</span>
                Eksporto CSV
              </button>
              <button
                onClick={() => void fetchOrders()}
                aria-label="Rifresko listen e porosive"
                className="inline-flex items-center gap-2 h-11 px-5 rounded-xl bg-primary hover:bg-blue-600 text-white text-xs font-semibold uppercase tracking-widest transition-all focus:outline-none focus:ring-2 focus:ring-primary"
              >
                <span className={`material-symbols-outlined text-lg ${isLoading ? 'animate-spin' : ''}`}>sync</span>
                Rifresko
              </button>
            </div>
          </div>
        </section>

        <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 md:gap-5">
          {[
            {
              label: 'Total Porosi',
              value: stats.totalOrders.toLocaleString(),
              icon: 'receipt_long',
              iconStyle: 'text-sky-700 bg-sky-100',
            },
            {
              label: 'Ne Proces',
              value: stats.activeOrders.toLocaleString(),
              icon: 'pending_actions',
              iconStyle: 'text-amber-700 bg-amber-100',
            },
            {
              label: 'Te Dorezuara',
              value: stats.deliveredOrders.toLocaleString(),
              icon: 'task_alt',
              iconStyle: 'text-emerald-700 bg-emerald-100',
            },
            {
              label: 'Vlera Totale',
              value: `${stats.totalRevenue.toFixed(2)} Lek`,
              icon: 'payments',
              iconStyle: 'text-indigo-700 bg-indigo-100',
            },
          ].map((card) => (
            <article
              key={card.label}
              className="rounded-2xl border border-slate-200 bg-white p-5 flex items-center gap-4 shadow-sm"
            >
              <div className={`size-12 rounded-xl flex items-center justify-center ${card.iconStyle}`}>
                <span className="material-symbols-outlined">{card.icon}</span>
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-600">{card.label}</p>
                <h3 className="text-2xl font-bold text-slate-800">{card.value}</h3>
              </div>
            </article>
          ))}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-4 md:p-5 space-y-4 shadow-sm">
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3">
            <input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Kerko porosi me emer klienti, email ose numer..."
              className="h-11 px-4 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 xl:col-span-2"
            />
            <select
              value={clientFilter}
              onChange={(e) => setClientFilter(e.target.value)}
              className="h-11 px-4 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-900 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
            >
              <option value="all">Te gjithe klientet</option>
              {clientOptions.map((clientName) => (
                <option key={clientName} value={clientName}>
                  {clientName}
                </option>
              ))}
            </select>
            <input
              type="date"
              value={dayFilter}
              onChange={(e) => setDayFilter(e.target.value)}
              className="h-11 px-4 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-900 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              title="Filtro sipas dites"
              aria-label="Filtro sipas dites"
            />
            <button
              type="button"
              onClick={() => {
                setSearchTerm('');
                setClientFilter('all');
                setDayFilter('');
              }}
              className="h-11 px-4 rounded-xl border border-slate-200 text-sm font-semibold text-slate-600 hover:text-primary hover:border-primary transition-all focus:outline-none focus:ring-2 focus:ring-primary"
            >
              Pastro filtrat
            </button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
            <p className="text-[11px] font-semibold text-slate-600">
              Duke shfaqur <span className="text-slate-800 font-semibold">{filteredOrders.length}</span> porosi te filtruara
            </p>
            <p className="text-[11px] font-semibold text-slate-600">
              Vlera e filtruar: <span className="text-primary font-semibold">{filteredRevenue.toFixed(2)} Lek</span>
            </p>
          </div>
        </section>

        {error && (
          <div className="rounded-xl border border-rose-300 bg-rose-50 text-rose-700 text-sm p-4">
            {error}
          </div>
        )}

        {actionMessage && (
          <div className="rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-700 text-sm p-4">
            {actionMessage}
          </div>
        )}

        <div className="rounded-[26px] border border-slate-200 bg-white shadow-sm overflow-hidden">
          {isLoading ? (
            <div className="flex items-center justify-center py-20">
              <div className="flex items-center gap-3 text-slate-500">
                <span className="material-symbols-outlined animate-spin">sync</span>
                <span className="text-sm font-medium">Duke ngarkuar porosite...</span>
              </div>
            </div>
          ) : filteredOrders.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-center">
              <div className="size-16 rounded-full bg-slate-100 flex items-center justify-center text-slate-400 mb-4">
                <span className="material-symbols-outlined text-3xl">receipt_long</span>
              </div>
              <h3 className="text-lg font-bold text-slate-800 mb-2">Nuk ka porosi</h3>
              <p className="text-sm text-slate-400 max-w-md">Nuk u gjet asnje porosi sipas filtrave aktuale.</p>
            </div>
          ) : (
            <div className="overflow-x-auto no-scrollbar">
              <table className="w-full min-w-[1320px] table-auto text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200">
                    <th className="w-[13%] px-4 py-3 text-[10px] font-semibold uppercase tracking-widest text-slate-600">Porosia</th>
                    <th className="w-[15%] px-4 py-3 text-[10px] font-semibold uppercase tracking-widest text-slate-600">Klienti</th>
                    <th className="w-[18%] px-4 py-3 text-[10px] font-semibold uppercase tracking-widest text-slate-600">Kontakti</th>
                    <th className="w-[13%] px-4 py-3 text-[10px] font-semibold uppercase tracking-widest text-slate-600">Data</th>
                    <th className="w-[7%] px-4 py-3 text-[10px] font-semibold uppercase tracking-widest text-slate-600 text-center">Art.</th>
                    <th className="w-[11%] px-4 py-3 text-[10px] font-semibold uppercase tracking-widest text-slate-600 text-right">Totali</th>
                    <th className="w-[9%] px-4 py-3 text-[10px] font-semibold uppercase tracking-widest text-slate-600 text-center">Statusi</th>
                    <th className="w-[9%] px-4 py-3 text-[10px] font-semibold uppercase tracking-widest text-slate-600 text-center">Pagesa</th>
                    <th className="w-[5%] px-4 py-3 text-[10px] font-semibold uppercase tracking-widest text-slate-600 text-center">Veprime</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredOrders.map((order) => {
                    const orderDate = order.ordered_at || order.created_at;
                    const parsedOrderDate = new Date(orderDate);
                    const customerName = getOrderCustomerName(order);
                    const customerEmail = getOrderCustomerEmail(order);
                    const customerPhone = getOrderCustomerPhone(order);
                    const customerInitial = customerName.trim().charAt(0).toUpperCase() || '?';
                    const canTogglePaid = !['failed', 'refunded'].includes(order.payment_status);
                    const dateLabel = Number.isNaN(parsedOrderDate.getTime())
                      ? '-'
                      : parsedOrderDate.toLocaleDateString('sq-AL', { day: '2-digit', month: '2-digit', year: 'numeric' });
                    const timeLabel = Number.isNaN(parsedOrderDate.getTime())
                      ? '-'
                      : parsedOrderDate.toLocaleTimeString('sq-AL', { hour: '2-digit', minute: '2-digit' });
                    return (
                      <tr key={order.id} className="hover:bg-slate-50 transition-colors">
                        <td className="px-4 py-3.5">
                          <span className="inline-flex items-center h-8 px-3 rounded-full bg-sky-50 border border-sky-200 whitespace-nowrap text-xs font-semibold text-sky-700" title={order.order_number}>
                            {order.order_number}
                          </span>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-2.5">
                            <div className="size-8 rounded-full bg-indigo-100 text-indigo-700 text-xs font-semibold flex items-center justify-center shrink-0">
                              {customerInitial}
                            </div>
                            <span className="block whitespace-nowrap text-sm font-bold text-slate-900" title={customerName}>
                              {customerName}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-slate-700 break-all" title={customerEmail}>
                              {customerEmail}
                            </p>
                            <p className="text-xs text-slate-400 break-all" title={customerPhone}>
                              {customerPhone}
                            </p>
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="text-xs text-slate-500 font-medium leading-tight">
                            <p>{dateLabel}</p>
                            <p className="text-slate-400">{timeLabel}</p>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-center text-sm font-bold text-slate-900">
                          {order.order_items?.length || 0}
                        </td>
                        <td className="px-4 py-3.5 text-right font-semibold text-primary text-sm">
                          {Number(order.total_amount || 0).toFixed(2)} Lek
                        </td>
                        <td className="px-4 py-3.5 text-center">
                          <span className={`inline-block max-w-full truncate text-[10px] font-semibold uppercase tracking-wide px-2 py-1 rounded-full ${statusStyle[order.status] || 'text-slate-700 bg-slate-200'}`}>
                            {order.status}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-center">
                          <div className="flex flex-col items-center gap-1.5">
                            <span className={`inline-block max-w-full truncate text-[10px] font-semibold uppercase tracking-wide px-2 py-1 rounded-full ${paymentStyle[order.payment_status] || 'text-slate-700 bg-slate-200'}`}>
                              {order.payment_status}
                            </span>
                            {canTogglePaid ? (
                              <label className="inline-flex items-center gap-1.5 text-[10px] font-bold text-slate-600">
                                <input
                                  type="checkbox"
                                  checked={order.payment_status === 'paid'}
                                  onChange={(e) => void updateOrderPaymentStatus(order, e.target.checked)}
                                  disabled={actionLoadingOrderId === order.id}
                                  className="size-3.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500/30"
                                />
                                Paguar
                              </label>
                            ) : (
                              <span className="text-[10px] font-bold text-slate-400">N/A</span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex items-center justify-center gap-1">
                            {order.status === 'pending' && (
                              <button
                                onClick={() => void approveOrder(order)}
                                disabled={actionLoadingOrderId === order.id}
                                title="Aprovo porosine"
                                aria-label="Aprovo porosine"
                                className="inline-flex size-8 items-center justify-center rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-all shadow-sm disabled:opacity-60 disabled:cursor-not-allowed"
                              >
                                <span className="material-symbols-outlined text-sm">task_alt</span>
                              </button>
                            )}
                            {['confirmed', 'processing', 'shipped'].includes(order.status) && (
                              <button
                                onClick={() => void approveDelivery(order)}
                                disabled={actionLoadingOrderId === order.id || order.payment_status !== 'paid'}
                                title={order.payment_status === 'paid' ? 'Aprovo dorezimin' : 'Konfirmo pagesen fillimisht'}
                                aria-label="Aprovo dorezimin"
                                className="inline-flex size-8 items-center justify-center rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 transition-all shadow-sm disabled:opacity-60 disabled:cursor-not-allowed"
                              >
                                <span className="material-symbols-outlined text-sm">local_shipping</span>
                              </button>
                            )}
                            <button
                              onClick={() => setSelectedOrder(order)}
                              title="Shiko detajet"
                              aria-label="Shiko detajet"
                              className="inline-flex size-8 items-center justify-center rounded-lg bg-white border border-slate-200 text-slate-600 hover:text-primary hover:border-primary transition-all shadow-sm"
                            >
                              <span className="material-symbols-outlined text-sm">visibility</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {selectedOrder && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-xl text-slate-800">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold">Detaje Porosie</h2>
                <p className="text-xs text-slate-500">{selectedOrder.order_number}</p>
              </div>
              <button
                onClick={() => setSelectedOrder(null)}
                className="size-8 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-400 hover:text-slate-700 transition-colors"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <div className="p-6 space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-slate-50 border border-slate-100 rounded-xl p-4">
                  <p className="text-xs font-semibold uppercase tracking-widest text-slate-500 mb-1">Klienti</p>
                  <p className="text-sm font-bold text-slate-900">{getOrderCustomerName(selectedOrder)}</p>
                  <p className="text-xs text-slate-600">{getOrderCustomerEmail(selectedOrder)}</p>
                  <p className="text-xs text-slate-500">{getOrderCustomerPhone(selectedOrder)}</p>
                </div>
                <div className="bg-slate-50 border border-slate-100 rounded-xl p-4">
                  <p className="text-xs font-semibold uppercase tracking-widest text-slate-500 mb-1">Statusi</p>
                  <p className="text-sm font-bold text-slate-900">{selectedOrder.status}</p>
                  <p className="text-xs text-slate-600">Pagesa: {selectedOrder.payment_status}</p>
                  {!['failed', 'refunded'].includes(selectedOrder.payment_status) ? (
                    <label className="mt-3 inline-flex items-center gap-2 text-xs font-bold text-slate-700">
                      <input
                        type="checkbox"
                        checked={selectedOrder.payment_status === 'paid'}
                        onChange={(e) => void updateOrderPaymentStatus(selectedOrder, e.target.checked)}
                        disabled={actionLoadingOrderId === selectedOrder.id}
                        className="size-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500/30"
                      />
                      Konfirmo pagesen
                    </label>
                  ) : (
                    <p className="mt-3 text-[11px] font-medium text-slate-400">Pagesa nuk mund te konfirmohet ne kete status.</p>
                  )}
                </div>
                <div className="bg-slate-50 border border-slate-100 rounded-xl p-4">
                  <p className="text-xs font-semibold uppercase tracking-widest text-slate-500 mb-1">Totali</p>
                  <p className="text-sm font-bold text-primary">{Number(selectedOrder.total_amount || 0).toFixed(2)} Lek</p>
                  <p className="text-xs text-slate-500">{new Date(selectedOrder.ordered_at || selectedOrder.created_at).toLocaleString()}</p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {selectedOrder.status === 'pending' && (
                  <button
                    onClick={() => void approveOrder(selectedOrder)}
                    disabled={actionLoadingOrderId === selectedOrder.id}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 transition-all shadow-sm disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    <span className="material-symbols-outlined text-sm">task_alt</span>
                    Aprovo Porosine
                  </button>
                )}
                {['confirmed', 'processing', 'shipped'].includes(selectedOrder.status) && (
                  <button
                    onClick={() => void approveDelivery(selectedOrder)}
                    disabled={actionLoadingOrderId === selectedOrder.id || selectedOrder.payment_status !== 'paid'}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 transition-all shadow-sm disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    <span className="material-symbols-outlined text-sm">local_shipping</span>
                    Aprovo Dorezimin
                  </button>
                )}
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                <table className="w-full min-w-[700px]">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200">
                      <th className="px-4 py-3 text-left text-[10px] font-semibold uppercase tracking-widest text-slate-600">Produkti</th>
                      <th className="px-4 py-3 text-center text-[10px] font-semibold uppercase tracking-widest text-slate-600">Sasia</th>
                      <th className="px-4 py-3 text-right text-[10px] font-semibold uppercase tracking-widest text-slate-600">Cmimi</th>
                      <th className="px-4 py-3 text-right text-[10px] font-semibold uppercase tracking-widest text-slate-600">Subtotal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(selectedOrder.order_items || []).map((item) => (
                      <tr key={item.id} className="hover:bg-slate-50 transition-colors">
                        <td className="px-4 py-3 text-sm font-medium text-slate-900">{item.product_name || 'Produkt i panjohur'}</td>
                        <td className="px-4 py-3 text-sm text-center text-slate-700">{item.quantity}</td>
                        <td className="px-4 py-3 text-sm text-right text-slate-700">{Number(item.unit_price || 0).toFixed(2)} Lek</td>
                        <td className="px-4 py-3 text-sm text-right font-bold text-primary">{Number(item.subtotal || 0).toFixed(2)} Lek</td>
                      </tr>
                    ))}
                    {(selectedOrder.order_items || []).length === 0 && (
                      <tr>
                        <td colSpan={4} className="px-4 py-8 text-center text-sm text-slate-500">
                          Nuk ka artikuj per kete porosi.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminMerchants;
