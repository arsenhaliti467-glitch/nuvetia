import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Page } from '../types';
import { supabase } from '../lib/supabase';
import { getExchangeRate, getExchangeRateALLtoEUR, formatPriceEUR, formatPriceALL, EXCHANGE_RATE_ALL_TO_EUR, FIXED_EUR_TO_ALL_RATE } from '../lib';
import { jsPDF } from 'jspdf';

// IBAN constants for different currencies
const IBAN_ALL = 'AL4220512046942263CLPRCLALLA';
const IBAN_EUR = 'AL0320512644942263CLPRCFEURA';

interface OrderItemRow {
  id: string;
  product_name?: string | null;
  quantity?: number;
  unit_price?: number;
  subtotal?: number;
  product?: {
    name?: string | null;
    image_url?: string | null;
  } | null;
}

interface CustomerOrderRow {
  id: string;
  order_number: string | null;
  user_id: string | null;
  customer_email: string | null;
  status: string;
  payment_status: string;
  total_amount: number;
  ordered_at: string | null;
  created_at: string;
  order_items: OrderItemRow[];
}

interface MyOrdersProps {
  onNavigate: (page: Page) => void;
}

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

const formatDualPrice = (allValue: number, rate: number): string => {
  const eur = formatPriceEUR(allValue);
  const all = formatPriceALL(allValue);
  return `${eur} / ${all}`;
};

function getBadgeClass(value: string, lookup: Record<string, string>): string {
  return lookup[String(value || '').toLowerCase()] || 'text-slate-700 bg-slate-200';
}

function toUiError(err: any): string {
  const message = String(err?.message || 'Deshtoi ngarkimi i porosive.');
  if (message.toLowerCase().includes('jwt') || message.toLowerCase().includes('auth')) {
    return 'Sesioni ka skaduar. Ju lutem kycuni perseri.';
  }
  if (message.toLowerCase().includes('permission denied') || message.toLowerCase().includes('row-level security')) {
    return 'Llogaria nuk ka leje per kete veprim ne Supabase.';
  }
  return message;
}

const formatOrderDate = (value: string | null | undefined): string => {
  if (!value) return '-';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '-';
  return parsed.toLocaleString('sq-AL', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const MyOrders: React.FC<MyOrdersProps> = ({ onNavigate }) => {
  const [orders, setOrders] = useState<CustomerOrderRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedOrder, setSelectedOrder] = useState<CustomerOrderRow | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'processing' | 'delivered' | 'cancelled'>('all');
  const [exchangeRate, setExchangeRate] = useState<number>(EXCHANGE_RATE_ALL_TO_EUR);
  const [currency, setCurrency] = useState<'EUR' | 'ALL'>(
    () => (typeof window !== 'undefined' ? (localStorage.getItem('myorders_currency') as 'EUR' | 'ALL') || 'EUR' : 'EUR')
  );

  // Fetch exchange rate on mount
  useEffect(() => {
    const loadExchangeRate = async () => {
      try {
        const rate = await getExchangeRateALLtoEUR();
        setExchangeRate(rate);
      } catch (err) {
        console.error('Failed to fetch exchange rate:', err);
      }
    };
    void loadExchangeRate();
  }, []);

  // Save currency preference to localStorage
  const handleCurrencyChange = (newCurrency: 'EUR' | 'ALL') => {
    setCurrency(newCurrency);
    if (typeof window !== 'undefined') {
      localStorage.setItem('myorders_currency', newCurrency);
    }
  };

  // Format price based on selected currency (input is now in ALL)
  const formatPrice = (allAmount: number): string => {
    if (currency === 'EUR') {
      return formatPriceEUR(allAmount);
    }
    return formatPriceALL(allAmount);
  };

  // Download invoice PDF for an order
  const downloadInvoicePDF = (order: CustomerOrderRow) => {
    const doc = new jsPDF({ unit: 'mm', format: 'a4' });
    const createdAt = new Date(order.ordered_at ? new Date(order.ordered_at) : new Date(order.created_at));
    const vatRate = 0.2;
    const companyName = 'Nuvetia';
    const currencyName = currency === 'EUR' ? 'EUR' : 'LEK';
    const selectedIBAN = currency === 'EUR' ? IBAN_EUR : IBAN_ALL;

    const formatPdfValue = (eurValue: number): string => {
      if (currency === 'EUR') {
        return formatPriceEUR(eurValue);
      }
      return formatPriceALL(eurValue * exchangeRate).replace(/ L$/, ` ${currencyName}`);
    };

    const margin = 12;
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();

    // Header
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(22);
    doc.setTextColor(40, 40, 40);
    doc.text(companyName, margin, 20);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(100, 100, 100);
    doc.text('Durres Plazh/13, Durres', margin, 26);
    doc.text('NIPT: L52110533K', margin, 31);

    // Invoice title
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(40, 40, 40);
    doc.text('FATURA', pageWidth - margin, 20, { align: 'right' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(100, 100, 100);
    doc.text(`Nr. ${order.order_number || order.id}`, pageWidth - margin, 26, { align: 'right' });
    doc.text(createdAt.toLocaleDateString('sq-AL'), pageWidth - margin, 31, { align: 'right' });

    // Payment Information Section with Currency and IBAN
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(40, 40, 40);
    doc.text('Informacioni i pageses', pageWidth - margin, 38, { align: 'right' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(80, 80, 80);
    doc.text(`Monedha: ${currencyName}`, pageWidth - margin, 43, { align: 'right' });
    doc.text(`IBAN: ${selectedIBAN}`, pageWidth - margin, 48, { align: 'right' });

    // Line
    doc.setDrawColor(200, 200, 200);
    doc.line(margin, 55, pageWidth - margin, 55);

    // Order items table
    let y = 65;
    const items = order.order_items || [];

    // Table header
    doc.setFillColor(248, 250, 252);
    doc.rect(margin, y - 5, pageWidth - 2 * margin, 8, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(100, 100, 100);
    doc.text('ARTIKULLI', margin + 2, y);
    doc.text('SASIA', margin + 90, y, { align: 'center' });
    doc.text('CMIMI', margin + 115, y, { align: 'right' });
    doc.text('SUBTOTAL', pageWidth - margin - 2, y, { align: 'right' });

    y += 8;

    // Table rows
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(40, 40, 40);

    let subtotal = 0;
    items.forEach((item) => {
      const itemName = item.product_name || item.product?.name || 'Produkt';
      const quantity = Math.max(1, Number(item.quantity || 0));
      const unitPrice = Number(item.unit_price || 0);
      const lineTotal = Number(item.subtotal || unitPrice * quantity);
      subtotal += lineTotal;

      const truncatedName = itemName.length > 45 ? itemName.substring(0, 42) + '...' : itemName;
      doc.text(truncatedName, margin + 2, y);
      doc.text(String(quantity), margin + 90, y, { align: 'center' });
      doc.text(formatPdfValue(unitPrice), margin + 115, y, { align: 'right' });
      doc.text(formatPdfValue(lineTotal), pageWidth - margin - 2, y, { align: 'right' });

      y += 7;
    });

    // Totals
    y += 5;
    doc.line(margin, y, pageWidth - margin, y);
    y += 8;

    const vat = subtotal * vatRate;
    const total = subtotal + vat;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text('Subtotal:', margin + 60, y);
    doc.text(formatPdfValue(subtotal), pageWidth - margin - 2, y, { align: 'right' });

    y += 6;
    doc.text('TVSH (20%):', margin + 60, y);
    doc.text(formatPdfValue(vat), pageWidth - margin - 2, y, { align: 'right' });

    y += 6;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('TOTAL:', margin + 60, y);
    doc.text(formatPdfValue(total), pageWidth - margin - 2, y, { align: 'right' });

    // Footer
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(150, 150, 150);
    doc.text(`Fature e gjeneruar nga ${companyName}.`, margin, pageHeight - 10);

    const safeOrderId = (order.order_number || order.id).replace(/[^\w-]+/g, '_');
    doc.save(`Invoice_${safeOrderId}.pdf`);
  };

  const fetchOrders = useCallback(async (showLoader: boolean = true) => {
    if (showLoader) setIsLoading(true);
    setError(null);

    try {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;

      const authUser = authData.user;
      if (!authUser) {
        setOrders([]);
        setError('Duhet te jeni te kycur per te pare porosite.');
        return;
      }

      const selectFields = `
        id,
        order_number,
        user_id,
        customer_email,
        status,
        payment_status,
        total_amount,
        ordered_at,
        created_at,
        order_items (
          id,
          product_name,
          quantity,
          unit_price,
          subtotal,
          product:products (
            name,
            image_url
          )
        )
      `;

      const { data: ordersByUserId, error: userIdError } = await supabase
        .from('orders')
        .select(selectFields)
        .eq('user_id', authUser.id)
        .order('ordered_at', { ascending: false })
        .limit(300);

      if (userIdError) throw userIdError;

      let merged = (ordersByUserId || []) as CustomerOrderRow[];

      if (authUser.email) {
        const { data: ordersByEmail, error: emailError } = await supabase
          .from('orders')
          .select(selectFields)
          .eq('customer_email', authUser.email)
          .order('ordered_at', { ascending: false })
          .limit(300);

        if (emailError) throw emailError;

        if (ordersByEmail && ordersByEmail.length > 0) {
          const uniqueMap = new Map<string, CustomerOrderRow>();
          merged.forEach((order) => uniqueMap.set(order.id, order));
          (ordersByEmail as CustomerOrderRow[]).forEach((order) => uniqueMap.set(order.id, order));

          merged = Array.from(uniqueMap.values()).sort((a, b) => {
            const aDate = new Date(a.ordered_at || a.created_at).getTime();
            const bDate = new Date(b.ordered_at || b.created_at).getTime();
            return bDate - aDate;
          });
        }
      }

      setOrders(merged);
    } catch (err) {
      console.error('Error fetching customer orders:', err);
      setError(toUiError(err));
    } finally {
      if (showLoader) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchOrders();
  }, [fetchOrders]);

  useEffect(() => {
    const channel = supabase
      .channel('customer-orders-live')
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

  const filteredOrders = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();

    return orders.filter((order) => {
      const orderStatus = String(order.status || '').toLowerCase();
      const matchesStatus = statusFilter === 'all' || orderStatus === statusFilter;
      if (!matchesStatus) return false;

      if (!query) return true;

      const idText = `${order.order_number || ''} ${order.id} ${order.customer_email || ''}`.toLowerCase();
      const itemsText = (order.order_items || [])
        .map((item) => item.product_name || item.product?.name || '')
        .join(' ')
        .toLowerCase();

      return idText.includes(query) || itemsText.includes(query);
    });
  }, [orders, searchTerm, statusFilter]);

  const orderStats = useMemo(() => {
    const totalOrders = orders.length;
    const pending = orders.filter((order) => String(order.status || '').toLowerCase() === 'pending').length;
    const delivered = orders.filter((order) => String(order.status || '').toLowerCase() === 'delivered').length;
    const paid = orders.filter((order) => String(order.payment_status || '').toLowerCase() === 'paid').length;

    return {
      totalOrders,
      pending,
      delivered,
      paid,
    };
  }, [orders]);

  const footerLabel = useMemo(() => {
    if (filteredOrders.length === 0) return 'Nuk ka porosi per filtrat aktuale';
    if (filteredOrders.length === 1) return 'Duke shfaqur 1 porosi';
    return `Duke shfaqur ${filteredOrders.length} porosi`;
  }, [filteredOrders.length]);

  return (
    <div className="flex-1 flex flex-col bg-slate-50">
      <main className="flex-1 px-4 md:px-8 py-6">
        <div className="max-w-[1250px] mx-auto space-y-5">
          <section className="rounded-lg border border-slate-200 bg-white p-6 md:p-8 shadow-sm">
            <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6">
              <div>
                <p className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-1 text-[10px] font-semibold uppercase tracking-widest text-primary">
                  <span className="material-symbols-outlined !text-sm">receipt_long</span>
                  Porosite
                </p>
                <h1 className="mt-3 text-3xl md:text-4xl font-bold tracking-tight text-slate-900">Historiku i Porosive</h1>
                <p className="mt-2 text-sm md:text-base text-slate-500 font-medium">
                  Kontrollo statusin e porosive dhe hap cdo porosi per te pare sakte cfare ke blere.
                </p>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-3">
                  <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-500">Totali</p>
                  <p className="text-xl font-bold text-slate-900">{orderStats.totalOrders}</p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-amber-50 px-3 py-3">
                  <p className="text-[10px] font-semibold uppercase tracking-widest text-amber-700">Ne pritje</p>
                  <p className="text-xl font-bold text-amber-700">{orderStats.pending}</p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-emerald-50 px-3 py-3">
                  <p className="text-[10px] font-semibold uppercase tracking-widest text-emerald-700">Te dorzuara</p>
                  <p className="text-xl font-bold text-emerald-700">{orderStats.delivered}</p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-blue-50 px-3 py-3">
                  <p className="text-[10px] font-semibold uppercase tracking-widest text-primary">Te paguara</p>
                  <p className="text-xl font-bold text-primary">{orderStats.paid}</p>
                </div>
              </div>
            </div>
          </section>

          <section className="rounded-lg border border-slate-200 bg-white p-4 md:p-5 shadow-sm">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
              <div className="lg:col-span-6 relative group">
                <span className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-primary transition-colors">
                  search
                </span>
                <input
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full h-12 rounded-lg border border-slate-200 bg-white pl-12 pr-4 text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-4 focus:ring-primary/10 focus:border-primary transition-all"
                  placeholder="Kerko sipas numrit te porosise ose artikullit..."
                  aria-label="Kerko porosi"
                />
              </div>

              <div className="lg:col-span-3">
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
                  className="w-full h-12 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold uppercase tracking-wider text-slate-500 focus:outline-none focus:ring-4 focus:ring-primary/10 focus:border-primary"
                  aria-label="Filtro sipas statusit"
                >
                  <option value="all">Te gjitha statuset</option>
                  <option value="pending">Pending</option>
                  <option value="processing">Processing</option>
                  <option value="delivered">Delivered</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>

              <div className="lg:col-span-3 flex gap-2">
                <button
                  onClick={() => {
                    setSearchTerm('');
                    setStatusFilter('all');
                  }}
                  className="h-12 px-4 rounded-lg border border-slate-200 bg-white text-xs font-semibold uppercase tracking-wider text-slate-500 hover:text-primary hover:border-primary transition-all focus:outline-none focus:ring-2 focus:ring-primary/30"
                >
                  Pastro
                </button>
                <button
                  onClick={() => void fetchOrders()}
                  className="h-12 flex-1 rounded-lg bg-white border border-slate-200 text-slate-500 text-xs font-semibold uppercase tracking-wider hover:text-primary hover:border-primary transition-all flex items-center justify-center gap-2 focus:outline-none focus:ring-2 focus:ring-primary/30"
                  aria-label="Rifresko porosite"
                >
                  <span className="material-symbols-outlined text-base">refresh</span>
                  Rifresko
                </button>
              </div>
            </div>
          </section>

          {/* Currency Selector */}
          <div className="flex items-center gap-2 mb-4">
            <span className="text-xs font-semibold text-slate-500">Valuta:</span>
            <div className="flex rounded-lg border border-slate-200 overflow-hidden">
              <button
                onClick={() => handleCurrencyChange('EUR')}
                className={`px-3 py-1.5 text-xs font-semibold transition-all focus:outline-none focus:ring-2 focus:ring-primary/30 ${
                  currency === 'EUR' 
                    ? 'bg-primary text-white' 
                    : 'bg-white text-slate-600 hover:bg-slate-50'
                }`}
                aria-pressed={currency === 'EUR'}
              >
                EUR
              </button>
              <button
                onClick={() => handleCurrencyChange('ALL')}
                className={`px-3 py-1.5 text-xs font-semibold transition-all focus:outline-none focus:ring-2 focus:ring-primary/30 ${
                  currency === 'ALL' 
                    ? 'bg-primary text-white' 
                    : 'bg-white text-slate-600 hover:bg-slate-50'
                }`}
                aria-pressed={currency === 'ALL'}
              >
                ALL
              </button>
            </div>
          </div>

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
              {error}
            </div>
          )}

          <section className="rounded-lg border border-slate-200 bg-white shadow-sm overflow-hidden">
            {isLoading ? (
              <div className="flex items-center justify-center py-20">
                <div className="flex items-center gap-3 text-slate-500">
                  <span className="material-symbols-outlined animate-spin">sync</span>
                  <span className="text-sm font-medium">Duke ngarkuar porosite...</span>
                </div>
              </div>
            ) : filteredOrders.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-20 text-center">
                <div className="size-16 rounded-lg bg-slate-100 flex items-center justify-center text-slate-400 mb-4">
                  <span className="material-symbols-outlined text-3xl">inventory_2</span>
                </div>
                <h3 className="text-lg font-bold text-slate-900 mb-2">Nuk ka porosi</h3>
                <p className="text-sm text-slate-500 max-w-md">Kur te kryeni porosi te reja, ato do te shfaqen ketu.</p>
              </div>
            ) : (
              <div className="overflow-x-auto no-scrollbar">
                <table className="w-full min-w-[1100px] text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200">
                      <th className="px-5 py-4 text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-500">Porosia</th>
                      <th className="px-5 py-4 text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-500">Data</th>
                      <th className="px-5 py-4 text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-500">Artikujt e blere</th>
                      <th className="px-5 py-4 text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-500 text-right">Totali</th>
                      <th className="px-5 py-4 text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-500 text-center">Statusi</th>
                      <th className="px-5 py-4 text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-500 text-center">Pagesa</th>
                      <th className="px-5 py-4 text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-500 text-center">Detaje</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredOrders.map((order) => {
                      const orderDate = order.ordered_at || order.created_at;
                      const orderedItems = order.order_items || [];
                      const previewItems = orderedItems.slice(0, 3);
                      const moreCount = Math.max(0, orderedItems.length - previewItems.length);

                      return (
                        <tr key={order.id} className="hover:bg-slate-50 transition-colors">
                          <td className="px-5 py-4">
                            <div className="flex flex-col">
                              <span className="font-bold text-sm text-slate-900">{order.order_number || order.id}</span>
                              <span className="text-[11px] font-semibold text-slate-500">{orderedItems.length} artikuj</span>
                            </div>
                          </td>
                          <td className="px-5 py-4 text-sm text-slate-500 font-semibold whitespace-nowrap">
                            {formatOrderDate(orderDate)}
                          </td>
                          <td className="px-5 py-4 text-sm text-slate-900 min-w-[320px]">
                            {orderedItems.length === 0 ? (
                              <span className="text-slate-400 text-xs font-medium">Pa artikuj</span>
                            ) : (
                              <div className="space-y-1">
                                {previewItems.map((item) => {
                                  const itemName = item.product_name || item.product?.name || 'Produkt';
                                  const quantity = Math.max(1, Number(item.quantity || 0));

                                  return (
                                    <p key={item.id} className="text-xs text-slate-700 truncate" title={itemName}>
                                      <span className="font-semibold">{itemName}</span> x{quantity}
                                    </p>
                                  );
                                })}
                                {moreCount > 0 && <p className="text-xs font-semibold text-primary">+{moreCount} artikuj te tjere</p>}
                              </div>
                            )}
                          </td>
                          <td className="px-5 py-4 text-sm font-bold text-primary text-right whitespace-nowrap">
                            {formatPrice(order.total_amount)}
                          </td>
                          <td className="px-5 py-4 text-center">
                            <span
                              className={`text-[10px] font-semibold uppercase tracking-wide px-2.5 py-1 rounded-full ${getBadgeClass(
                                order.status,
                                statusStyle
                              )}`}
                            >
                              {order.status}
                            </span>
                          </td>
                          <td className="px-5 py-4 text-center">
                            <span
                              className={`text-[10px] font-semibold uppercase tracking-wide px-2.5 py-1 rounded-full ${getBadgeClass(
                                order.payment_status,
                                paymentStyle
                              )}`}
                            >
                              {order.payment_status}
                            </span>
                          </td>
                          <td className="px-5 py-4 text-center">
                            <button
                              onClick={() => setSelectedOrder(order)}
                              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-200 bg-white text-slate-500 text-xs font-semibold hover:text-primary hover:border-primary transition-all focus:outline-none focus:ring-2 focus:ring-primary/30"
                              aria-label="Hap porosine"
                            >
                              <span className="material-symbols-outlined text-sm">visibility</span>
                              Hap porosine
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            <div className="px-5 py-4 bg-slate-50 border-t border-slate-100">
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-400">{footerLabel}</p>
            </div>
          </section>

          <div className="flex justify-center pt-2">
            <button
              onClick={() => onNavigate(Page.CATALOG)}
              className="inline-flex items-center gap-2 h-10 px-4 rounded-lg border border-slate-200 bg-white text-xs font-semibold uppercase tracking-wider text-slate-500 hover:text-primary hover:border-primary transition-all focus:outline-none focus:ring-2 focus:ring-primary/30"
            >
              <span className="material-symbols-outlined text-base">shopping_basket</span>
              Kthehu te Katalogu
            </button>
          </div>

          {selectedOrder && (
            <div
              className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[1px] flex items-center justify-center p-4"
              onClick={() => setSelectedOrder(null)}
              role="dialog"
              aria-modal="true"
              aria-labelledby="order-details-title"
            >
              <div
                className="w-full max-w-5xl max-h-[90vh] overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-xl"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="px-6 py-4 border-b border-slate-100 flex items-start justify-between gap-4">
                  <div>
                    <h2 id="order-details-title" className="text-xl font-bold text-slate-900">Detajet e Porosise</h2>
                    <p className="text-xs font-semibold text-slate-500 mt-0.5">{selectedOrder.order_number || selectedOrder.id}</p>
                    <p className="text-xs text-slate-500 mt-1">{formatOrderDate(selectedOrder.ordered_at || selectedOrder.created_at)}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => downloadInvoicePDF(selectedOrder)}
                      className="size-9 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-500 hover:text-primary transition-colors focus:outline-none focus:ring-2 focus:ring-primary/30"
                      aria-label="Shkarko PDF"
                      title="Shkarko Faturen PDF"
                    >
                      <span className="material-symbols-outlined">picture_as_pdf</span>
                    </button>
                    <button
                      onClick={() => setSelectedOrder(null)}
                      className="size-9 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-500 hover:text-slate-800 transition-colors focus:outline-none focus:ring-2 focus:ring-slate-400/30"
                      aria-label="Mbyll"
                    >
                      <span className="material-symbols-outlined">close</span>
                    </button>
                  </div>
                </div>

                <div className="p-6 space-y-5">
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                      <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-500 mb-1">Statusi</p>
                      <span className={`inline-flex text-[10px] font-semibold uppercase tracking-wide px-2.5 py-1 rounded-full ${getBadgeClass(selectedOrder.status, statusStyle)}`}>
                        {selectedOrder.status}
                      </span>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                      <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-500 mb-1">Pagesa</p>
                      <span className={`inline-flex text-[10px] font-semibold uppercase tracking-wide px-2.5 py-1 rounded-full ${getBadgeClass(selectedOrder.payment_status, paymentStyle)}`}>
                        {selectedOrder.payment_status}
                      </span>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                      <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-500 mb-1">Artikuj</p>
                      <p className="text-lg font-bold text-slate-900">{(selectedOrder.order_items || []).length}</p>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                      <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-500 mb-1">Totali</p>
                      <p className="text-lg font-bold text-primary">{formatPrice(selectedOrder.total_amount)}</p>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-slate-200 overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[760px]">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200">
                            <th className="px-4 py-3 text-left text-[10px] font-black uppercase tracking-[0.2em] text-slate-500">Artikulli</th>
                            <th className="px-4 py-3 text-center text-[10px] font-black uppercase tracking-[0.2em] text-slate-500">Sasia</th>
                            <th className="px-4 py-3 text-right text-[10px] font-black uppercase tracking-[0.2em] text-slate-500">Cmimi</th>
                            <th className="px-4 py-3 text-right text-[10px] font-black uppercase tracking-[0.2em] text-slate-500">Subtotal</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {(selectedOrder.order_items || []).map((item) => {
                            const itemName = item.product_name || item.product?.name || 'Produkt i panjohur';
                            const quantity = Math.max(1, Number(item.quantity || 0));
                            const unitPrice = Number(item.unit_price || 0);
                            const subtotal = Number(item.subtotal || unitPrice * quantity);

                            return (
                              <tr key={item.id}>
                                <td className="px-4 py-3 text-sm text-slate-900">
                                  <div className="flex items-center gap-2.5">
                                    {item.product?.image_url ? (
                                      <img
                                        src={item.product.image_url}
                                        alt={itemName}
                                        className="w-9 h-9 rounded-lg object-cover border border-slate-100"
                                        loading="lazy"
                                      />
                                    ) : (
                                      <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-400 flex items-center justify-center">
                                        <span className="material-symbols-outlined text-sm">image</span>
                                      </div>
                                    )}
                                    <span className="font-semibold">{itemName}</span>
                                  </div>
                                </td>
                                <td className="px-4 py-3 text-sm text-center font-semibold text-slate-700">{quantity}</td>
                                <td className="px-4 py-3 text-sm text-right text-slate-700">{formatPrice(unitPrice)}</td>
                                <td className="px-4 py-3 text-sm text-right font-black text-slate-900">{formatPrice(subtotal)}</td>
                              </tr>
                            );
                          })}
                          {(selectedOrder.order_items || []).length === 0 && (
                            <tr>
                              <td colSpan={4} className="px-4 py-10 text-center text-sm text-slate-500">
                                Nuk ka artikuj per kete porosi.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div className="flex items-center justify-between">
                    <p className="text-sm text-slate-500">Lista e mesiperme tregon artikujt qe ke blere ne kete porosi.</p>
                    <button
                      onClick={() => setSelectedOrder(null)}
                      className="h-10 px-4 rounded-xl bg-primary text-white text-xs font-black uppercase tracking-wider hover:bg-blue-600 transition-all"
                    >
                      Mbyll
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};

export default MyOrders;
