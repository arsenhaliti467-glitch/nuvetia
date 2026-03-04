import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Page } from '../types';
import { supabase } from '../lib/supabase';
import { getExchangeRate, getExchangeRateALLtoEUR, formatPriceALL, EXCHANGE_RATE_ALL_TO_EUR, FIXED_EUR_TO_ALL_RATE } from '../lib';

interface AdminDashboardProps {
  onNavigate: (page: Page) => void;
}

interface DashboardStats {
  totalProducts: number;
  activeStores: number;
  lowStockItems: number;
  outOfStockItems: number;
}

interface AlertItem {
  id: string;
  name: string;
  qty: number;
  status: 'KRITIKE' | 'ALARM';
}

interface SalesOrderRow {
  id: string;
  status: string;
  total_amount: number | null;
  ordered_at: string | null;
  delivered_at: string | null;
  created_at: string;
  order_items?: Array<{
    quantity: number | null;
    subtotal: number | null;
    total_amount: number | null;
    unit_price: number | null;
  }> | null;
}

type SalesView = 'daily' | 'month_compare' | 'year_compare';
type SalesMetric = 'count' | 'value';

interface SalesBucket {
  label: string;
  count: number;
  amount: number;
}

interface MonthCompareBucket {
  label: string;
  thisYearCount: number;
  thisYearAmount: number;
  lastYearCount: number;
  lastYearAmount: number;
}

interface SalesPoint {
  day: Date;
  dayKey: string;
  year: number;
  month: number;
  units: number;
  amount: number;
}

interface ChartPoint {
  x: number;
  y: number;
  value: number;
  label: string;
}

const MONTH_LABELS = ['Jan', 'Shk', 'Mar', 'Pri', 'Maj', 'Qer', 'Kor', 'Gsh', 'Sht', 'Tet', 'Nen', 'Dhj'];
const CHART_FRAME = {
  width: 1120,
  height: 360,
  left: 56,
  right: 24,
  top: 20,
  bottom: 56,
};

const startOfDay = (date: Date): Date => {
  const result = new Date(date);
  result.setHours(0, 0, 0, 0);
  return result;
};

const toLocalDateKey = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

const parseSalesOrderDate = (row: SalesOrderRow): Date | null => {
  const raw = row.delivered_at || row.ordered_at || row.created_at;
  if (!raw) return null;
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const buildLinePath = (points: Array<{ x: number; y: number }>): string =>
  points.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`).join(' ');

const formatCompactValue = (value: number): string => {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}k`;
  return `${Math.round(value)}`;
};

const AdminDashboard: React.FC<AdminDashboardProps> = ({ onNavigate }) => {
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastSync, setLastSync] = useState<Date | null>(null);
  const [salesView, setSalesView] = useState<SalesView>('daily');
  const [salesMetric, setSalesMetric] = useState<SalesMetric>('value');
  const [salesRows, setSalesRows] = useState<SalesOrderRow[]>([]);
  const [stats, setStats] = useState<DashboardStats>({
    totalProducts: 0,
    activeStores: 0,
    lowStockItems: 0,
    outOfStockItems: 0,
  });
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [hoveredPointIndex, setHoveredPointIndex] = useState<number | null>(null);
  const [exchangeRate, setExchangeRate] = useState<number>(EXCHANGE_RATE_ALL_TO_EUR);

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

  const fetchDeliveredOrders = useCallback(async (): Promise<SalesOrderRow[]> => {
    const pageSize = 1000;
    const maxBatches = 120;
    const allRows: SalesOrderRow[] = [];

    for (let batch = 0; batch < maxBatches; batch += 1) {
      const from = batch * pageSize;
      const to = from + pageSize - 1;

      const { data, error: salesError } = await supabase
        .from('orders')
        .select(`
          id,
          status,
          total_amount,
          ordered_at,
          delivered_at,
          created_at,
          order_items (
            quantity,
            subtotal,
            total_amount,
            unit_price
          )
        `)
        .eq('status', 'delivered')
        .order('created_at', { ascending: true })
        .range(from, to);

      if (salesError) throw salesError;

      const chunk = (data || []) as SalesOrderRow[];
      allRows.push(...chunk);

      if (chunk.length < pageSize) break;
    }

    return allRows;
  }, []);

  const loadDashboardData = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      const [productsRes, storesRes, inventoryRes, deliveredOrders] = await Promise.all([
        supabase.from('products').select('id', { count: 'exact', head: true }),
        supabase.from('stores').select('id', { count: 'exact', head: true }).eq('is_active', true),
        supabase
          .from('inventory')
          .select('id, product_id, quantity_available, reorder_level, product:products(name)')
          .order('quantity_available', { ascending: true })
          .limit(500),
        fetchDeliveredOrders(),
      ]);

      if (productsRes.error) throw productsRes.error;
      if (storesRes.error) throw storesRes.error;
      if (inventoryRes.error) throw inventoryRes.error;
      const rows = (inventoryRes.data || []) as any[];
      let lowStockItems = 0;
      let outOfStockItems = 0;
      const seenProducts = new Set<string>();
      const nextAlerts: AlertItem[] = [];

      rows.forEach((row) => {
        const productId = String(row.product_id || row.id || '');
        if (!productId) return;

        const qty = Number(row.quantity_available ?? 0);
        const threshold = Math.max(Number(row.reorder_level ?? 10), 1);
        const productName =
          typeof row.product?.name === 'string' && row.product.name.trim().length > 0
            ? row.product.name
            : 'Produkt pa emer';

        if (qty === 0) {
          outOfStockItems += 1;
          if (!seenProducts.has(productId)) {
            nextAlerts.push({ id: productId, name: productName, qty, status: 'KRITIKE' });
            seenProducts.add(productId);
          }
          return;
        }

        if (qty <= threshold) {
          lowStockItems += 1;
          if (!seenProducts.has(productId)) {
            nextAlerts.push({ id: productId, name: productName, qty, status: 'ALARM' });
            seenProducts.add(productId);
          }
        }
      });

      setStats({
        totalProducts: productsRes.count || 0,
        activeStores: storesRes.count || 0,
        lowStockItems,
        outOfStockItems,
      });
      setSalesRows(deliveredOrders);
      setAlerts(nextAlerts.slice(0, 4));
      setLastSync(new Date());
    } catch (err: any) {
      console.error('[AdminDashboard] Failed to load data:', err);
      setError(err?.message || 'Nuk u arrit lidhja me databazen.');
    } finally {
      setIsLoading(false);
    }
  }, [fetchDeliveredOrders]);

  useEffect(() => {
    void loadDashboardData();
  }, [loadDashboardData]);

  const metricCards = useMemo(
    () => [
      {
        label: 'Produkte Totale',
        val: stats.totalProducts.toLocaleString(),
        trend: 'LIVE',
        color: 'text-sky-300',
        bg: 'bg-sky-500/15',
        icon: 'inventory_2',
      },
      {
        label: 'Dyqane Aktive',
        val: stats.activeStores.toLocaleString(),
        trend: 'LIVE',
        color: 'text-indigo-300',
        bg: 'bg-indigo-500/15',
        icon: 'storefront',
      },
      {
        label: 'Stok i Ulet',
        val: stats.lowStockItems.toLocaleString(),
        trend: stats.lowStockItems > 0 ? 'ALARM' : 'OK',
        color: 'text-amber-300',
        bg: 'bg-amber-500/15',
        icon: 'warning',
      },
      {
        label: 'Pa Stok',
        val: stats.outOfStockItems.toLocaleString(),
        trend: stats.outOfStockItems > 0 ? 'KRITIKE' : 'OK',
        color: 'text-rose-300',
        bg: 'bg-rose-500/15',
        icon: 'error',
      },
    ],
    [stats]
  );

  const normalizedSales = useMemo<SalesPoint[]>(() => {
    return salesRows
      .map((row) => {
        const parsedDate = parseSalesOrderDate(row);
        if (!parsedDate) return null;
        const day = startOfDay(parsedDate);
        const orderItems = Array.isArray(row.order_items) ? row.order_items : [];
        const unitsFromItems = orderItems.reduce(
          (sum, item) => sum + Math.max(Number(item.quantity || 0), 0),
          0
        );
        const amountFromItems = orderItems.reduce((sum, item) => {
          const itemTotal =
            Number(item.total_amount ?? item.subtotal ?? 0) ||
            Number(item.unit_price || 0) * Math.max(Number(item.quantity || 0), 0);
          return sum + Math.max(itemTotal, 0);
        }, 0);
        const fallbackOrderAmount = Math.max(Number(row.total_amount || 0), 0);

        return {
          day,
          dayKey: toLocalDateKey(day),
          year: day.getFullYear(),
          month: day.getMonth(),
          units: unitsFromItems > 0 ? unitsFromItems : 1,
          amount: fallbackOrderAmount > 0 ? fallbackOrderAmount : amountFromItems,
        } as SalesPoint;
      })
      .filter((row): row is SalesPoint => row !== null)
      .sort((a, b) => a.day.getTime() - b.day.getTime());
  }, [salesRows]);

  const dailyBuckets = useMemo<SalesBucket[]>(() => {
    if (normalizedSales.length === 0) return [];

    const firstDay = normalizedSales[0].day;
    const today = startOfDay(new Date());
    const buckets: SalesBucket[] = [];
    const indexByDate = new Map<string, number>();

    for (let cursor = new Date(firstDay); cursor <= today; cursor.setDate(cursor.getDate() + 1)) {
      const key = toLocalDateKey(cursor);
      const label = `${String(cursor.getDate()).padStart(2, '0')}/${String(cursor.getMonth() + 1).padStart(2, '0')}`;
      indexByDate.set(key, buckets.length);
      buckets.push({ label, count: 0, amount: 0 });
    }

    normalizedSales.forEach((sale) => {
      const idx = indexByDate.get(sale.dayKey);
      if (idx === undefined) return;
      buckets[idx].count += sale.units;
      buckets[idx].amount += sale.amount;
    });

    return buckets;
  }, [normalizedSales]);

  const currentYear = new Date().getFullYear();

  const monthCompareBuckets = useMemo<MonthCompareBucket[]>(() => {
    const buckets = MONTH_LABELS.map((label) => ({
      label,
      thisYearCount: 0,
      thisYearAmount: 0,
      lastYearCount: 0,
      lastYearAmount: 0,
    }));

    normalizedSales.forEach((sale) => {
      if (sale.year === currentYear) {
        buckets[sale.month].thisYearCount += sale.units;
        buckets[sale.month].thisYearAmount += sale.amount;
      } else if (sale.year === currentYear - 1) {
        buckets[sale.month].lastYearCount += sale.units;
        buckets[sale.month].lastYearAmount += sale.amount;
      }
    });

    return buckets;
  }, [currentYear, normalizedSales]);

  const yearBuckets = useMemo<SalesBucket[]>(() => {
    const byYear = new Map<number, SalesBucket>();

    normalizedSales.forEach((sale) => {
      if (!byYear.has(sale.year)) {
        byYear.set(sale.year, { label: String(sale.year), count: 0, amount: 0 });
      }

      const bucket = byYear.get(sale.year)!;
      bucket.count += sale.units;
      bucket.amount += sale.amount;
    });

    return Array.from(byYear.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([, bucket]) => bucket);
  }, [normalizedSales]);

  const allTimeTotals = useMemo(() => {
    return normalizedSales.reduce(
      (acc, sale) => ({
        count: acc.count + sale.units,
        amount: acc.amount + sale.amount,
      }),
      { count: 0, amount: 0 }
    );
  }, [normalizedSales]);

  const dailySeries = useMemo(() => {
    const maxPoints = 90;
    const source = dailyBuckets.slice(-maxPoints);
    return source.map((bucket) => ({
      label: bucket.label,
      primary: salesMetric === 'value' ? bucket.amount : bucket.count,
    }));
  }, [dailyBuckets, salesMetric]);

  const monthCompareSeries = useMemo(() => {
    return monthCompareBuckets.map((bucket) => ({
      label: bucket.label,
      primary: salesMetric === 'value' ? bucket.thisYearAmount : bucket.thisYearCount,
      secondary: salesMetric === 'value' ? bucket.lastYearAmount : bucket.lastYearCount,
    }));
  }, [monthCompareBuckets, salesMetric]);

  const yearSeries = useMemo(() => {
    return yearBuckets.map((bucket) => ({
      label: bucket.label,
      primary: salesMetric === 'value' ? bucket.amount : bucket.count,
    }));
  }, [salesMetric, yearBuckets]);

  const activeSeries = salesView === 'daily' ? dailySeries : salesView === 'month_compare' ? monthCompareSeries : yearSeries;
  const chartPrimaryValues = activeSeries.map((point) => point.primary);
  const chartSecondaryValues = salesView === 'month_compare' ? activeSeries.map((point) => point.secondary || 0) : [];

  const chartMaxValue = useMemo(() => {
    const combined = salesView === 'month_compare' ? [...chartPrimaryValues, ...chartSecondaryValues] : chartPrimaryValues;
    return combined.reduce((max, value) => Math.max(max, value), 0);
  }, [chartPrimaryValues, chartSecondaryValues, salesView]);

  const chartPlotWidth = CHART_FRAME.width - CHART_FRAME.left - CHART_FRAME.right;
  const chartPlotHeight = CHART_FRAME.height - CHART_FRAME.top - CHART_FRAME.bottom;
  const chartBottomY = CHART_FRAME.top + chartPlotHeight;

  const chartPrimaryPoints = useMemo<ChartPoint[]>(() => {
    if (activeSeries.length === 0) return [];
    return activeSeries.map((point, index) => {
      const x =
        activeSeries.length === 1
          ? CHART_FRAME.left + chartPlotWidth / 2
          : CHART_FRAME.left + (index / (activeSeries.length - 1)) * chartPlotWidth;
      const y = chartBottomY - (chartMaxValue > 0 ? (point.primary / chartMaxValue) * chartPlotHeight : 0);
      return { x, y, value: point.primary, label: point.label };
    });
  }, [activeSeries, chartBottomY, chartMaxValue, chartPlotHeight, chartPlotWidth]);

  const chartSecondaryPoints = useMemo<ChartPoint[]>(() => {
    if (salesView !== 'month_compare' || activeSeries.length === 0) return [];
    return activeSeries.map((point, index) => {
      const x =
        activeSeries.length === 1
          ? CHART_FRAME.left + chartPlotWidth / 2
          : CHART_FRAME.left + (index / (activeSeries.length - 1)) * chartPlotWidth;
      const metric = point.secondary || 0;
      const y = chartBottomY - (chartMaxValue > 0 ? (metric / chartMaxValue) * chartPlotHeight : 0);
      return { x, y, value: metric, label: point.label };
    });
  }, [activeSeries, chartBottomY, chartMaxValue, chartPlotHeight, chartPlotWidth, salesView]);

  const chartPrimaryPath = useMemo(() => buildLinePath(chartPrimaryPoints), [chartPrimaryPoints]);
  const chartSecondaryPath = useMemo(() => buildLinePath(chartSecondaryPoints), [chartSecondaryPoints]);

  const chartAreaPath = useMemo(() => {
    if (chartPrimaryPoints.length === 0) return '';
    return `${buildLinePath(chartPrimaryPoints)} L ${chartPrimaryPoints[chartPrimaryPoints.length - 1].x} ${chartBottomY} L ${chartPrimaryPoints[0].x} ${chartBottomY} Z`;
  }, [chartBottomY, chartPrimaryPoints]);

  const yAxisTicks = useMemo(() => {
    const tickCount = 4;
    return Array.from({ length: tickCount + 1 }, (_, index) => {
      const ratio = index / tickCount;
      const y = CHART_FRAME.top + ratio * chartPlotHeight;
      const value = chartMaxValue * (1 - ratio);
      return { y, value };
    });
  }, [chartMaxValue, chartPlotHeight]);

  const xLabelStep = useMemo(() => {
    if (activeSeries.length <= 1) return 1;
    if (salesView === 'daily') return Math.max(1, Math.floor(activeSeries.length / 10));
    return 1;
  }, [activeSeries.length, salesView]);

  const metricUnit = salesMetric === 'value' ? 'L' : 'njesi';
  const metricFormatter = (value: number) =>
    salesMetric === 'value'
      ? formatPriceALL(value)
      : `${Math.round(value).toLocaleString()} njesi`;

  const chartPrimaryTotal = useMemo(
    () => activeSeries.reduce((sum, point) => sum + point.primary, 0),
    [activeSeries]
  );

  const chartSecondaryTotal = useMemo(
    () => activeSeries.reduce((sum, point) => sum + (point.secondary || 0), 0),
    [activeSeries]
  );

  const chartPrimaryAverage = useMemo(
    () => (activeSeries.length > 0 ? chartPrimaryTotal / activeSeries.length : 0),
    [activeSeries.length, chartPrimaryTotal]
  );

  const chartComparison = useMemo(() => {
    if (activeSeries.length === 0) return null;

    if (salesView === 'month_compare') {
      const baseline = chartSecondaryTotal;
      const delta = chartPrimaryTotal - baseline;
      const percent = baseline > 0 ? (delta / baseline) * 100 : chartPrimaryTotal > 0 ? 100 : 0;
      return {
        label: `${currentYear} vs ${currentYear - 1}`,
        delta,
        percent,
      };
    }

    const splitIndex = Math.floor(activeSeries.length / 2);
    if (splitIndex === 0 || splitIndex >= activeSeries.length) return null;

    const previousHalf = activeSeries.slice(0, splitIndex).reduce((sum, point) => sum + point.primary, 0);
    const currentHalf = activeSeries.slice(splitIndex).reduce((sum, point) => sum + point.primary, 0);
    const delta = currentHalf - previousHalf;
    const percent = previousHalf > 0 ? (delta / previousHalf) * 100 : currentHalf > 0 ? 100 : 0;

    return {
      label: 'Pjesa e fundit vs e para',
      delta,
      percent,
    };
  }, [activeSeries, chartPrimaryTotal, chartSecondaryTotal, currentYear, salesView]);

  const chartPeak = useMemo(() => {
    if (chartPrimaryPoints.length === 0) return null;
    return chartPrimaryPoints.reduce((top, point) => (point.value > top.value ? point : top), chartPrimaryPoints[0]);
  }, [chartPrimaryPoints]);

  const chartMinWidth = useMemo(
    () => (salesView === 'daily' ? Math.max(980, activeSeries.length * 18) : 980),
    [activeSeries.length, salesView]
  );
  const showPointDots = activeSeries.length <= 24;

  const isDailyWindowTrimmed = salesView === 'daily' && dailyBuckets.length > dailySeries.length;

  useEffect(() => {
    setHoveredPointIndex(null);
  }, [salesMetric, salesView, activeSeries.length]);

  const salesViewLabel =
    salesView === 'daily'
      ? 'Ditore (90 ditet e fundit)'
      : salesView === 'month_compare'
        ? 'Krahasim Mujor'
        : 'Krahasim Vjetor';

  const salesRangeLabel =
    salesView === 'daily'
      ? 'Trend i perditesuar ditor'
      : salesView === 'month_compare'
        ? `${currentYear} kundrejt ${currentYear - 1} (muaj per muaj)`
        : 'Shitjet totale per cdo vit';

  const chartPeriodLabel = useMemo(() => {
    if (activeSeries.length === 0) return 'Pa interval kohor';

    if (salesView === 'daily') {
      const periodEnd = startOfDay(new Date());
      const periodStart = new Date(periodEnd);
      periodStart.setDate(periodEnd.getDate() - (activeSeries.length - 1));
      return `${periodStart.toLocaleDateString('sq-AL')} - ${periodEnd.toLocaleDateString('sq-AL')}`;
    }

    if (salesView === 'month_compare') {
      return `${currentYear} krahasuar me ${currentYear - 1} (12 muaj)`;
    }

    const first = activeSeries[0]?.label;
    const last = activeSeries[activeSeries.length - 1]?.label;
    return first === last ? first : `${first} - ${last}`;
  }, [activeSeries, currentYear, salesView]);

  const hoveredPrimaryPoint =
    hoveredPointIndex !== null && hoveredPointIndex >= 0 && hoveredPointIndex < chartPrimaryPoints.length
      ? chartPrimaryPoints[hoveredPointIndex]
      : null;

  const hoveredSecondaryPoint =
    salesView === 'month_compare' &&
    hoveredPointIndex !== null &&
    hoveredPointIndex >= 0 &&
    hoveredPointIndex < chartSecondaryPoints.length
      ? chartSecondaryPoints[hoveredPointIndex]
      : null;

  const chartTooltip = hoveredPrimaryPoint
    ? (() => {
        const width = salesView === 'month_compare' ? 220 : 184;
        const height = salesView === 'month_compare' ? 76 : 58;
        const x = Math.min(
          Math.max(hoveredPrimaryPoint.x + 12, CHART_FRAME.left + 8),
          CHART_FRAME.width - CHART_FRAME.right - width - 8
        );
        const y = Math.max(CHART_FRAME.top + 8, hoveredPrimaryPoint.y - height - 10);
        return {
          x,
          y,
          width,
          height,
          label: hoveredPrimaryPoint.label,
          primaryValue: metricFormatter(hoveredPrimaryPoint.value),
          secondaryValue: hoveredSecondaryPoint ? metricFormatter(hoveredSecondaryPoint.value) : null,
        };
      })()
    : null;

  const comparisonTone =
    chartComparison && chartComparison.delta > 0
      ? 'text-emerald-300'
      : chartComparison && chartComparison.delta < 0
        ? 'text-rose-300'
        : 'text-slate-300';

  const comparisonPrefix = chartComparison && chartComparison.delta > 0 ? '+' : '';

  const systemStatusLabel = error ? 'Gabim ne lidhje' : isLoading ? 'Duke sinkronizuar' : 'Operacional';
  const systemStatusTone = error ? 'text-rose-300' : isLoading ? 'text-amber-300' : 'text-emerald-300';
  const systemStatusDot = error ? 'bg-rose-400' : isLoading ? 'bg-amber-400' : 'bg-emerald-400';

  return (
    <main className="flex-1 relative overflow-y-auto no-scrollbar bg-[#060d1a] text-white">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-24 -left-20 size-[360px] rounded-full bg-sky-500/20 blur-3xl" />
        <div className="absolute top-[30%] -right-24 size-[320px] rounded-full bg-indigo-500/20 blur-3xl" />
        <div className="absolute bottom-0 left-[35%] size-[280px] rounded-full bg-cyan-500/10 blur-3xl" />
      </div>

      <div className="relative max-w-[1500px] mx-auto px-4 md:px-8 lg:px-10 py-6 md:py-8 lg:py-10 space-y-6">
        <section className="relative overflow-hidden rounded-[30px] border border-white/10 bg-gradient-to-br from-[#122237]/95 via-[#0e1c2f]/95 to-[#0a1425]/95 p-6 md:p-8 shadow-[0_20px_60px_rgba(0,0,0,0.35)]">
          <div className="absolute -top-20 right-10 size-40 rounded-full bg-white/10 blur-3xl" />
          <div className="absolute -bottom-24 -left-14 size-56 rounded-full bg-sky-500/20 blur-3xl" />

          <div className="relative z-10 flex flex-col xl:flex-row items-start justify-between gap-6">
            <div className="space-y-4 max-w-3xl">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-sky-400/30 bg-sky-500/10 text-sky-200 text-[10px] font-semibold uppercase tracking-widest">
                <span className="material-symbols-outlined !text-sm">dashboard</span>
                Paneli Administrativ
              </div>
              <h1 className="text-3xl md:text-5xl font-bold tracking-tight leading-tight">
                Nuvetia Control Deck
              </h1>
              <p className="text-slate-300 text-sm md:text-base max-w-2xl">
                Qendra operative per monitorimin e shitjeve, stokut dhe shendetit te rrjetit B2B ne kohe reale.
              </p>
            </div>

            <div className="w-full xl:w-auto min-w-[280px] rounded-2xl border border-white/15 bg-white/5 backdrop-blur-md p-4 md:p-5">
              <p className="text-[10px] uppercase tracking-[0.2em] font-semibold text-slate-400">Statusi i sistemit</p>
              <div className="mt-2 flex items-center gap-3">
                <span className={`relative flex h-3 w-3 shrink-0 ${systemStatusDot} rounded-full`}>
                  <span className={`absolute inline-flex h-full w-full rounded-full ${systemStatusDot} opacity-75 ${error ? '' : 'animate-ping'}`} />
                </span>
                <span className={`text-sm font-semibold ${systemStatusTone}`}>{systemStatusLabel}</span>
              </div>
              <p className="text-xs text-slate-400 mt-2">
                {lastSync ? `Sinkronizimi i fundit: ${lastSync.toLocaleTimeString()}` : 'Duke pritur sinkronizimin fillestar...'}
              </p>
              <button
                  onClick={() => void loadDashboardData()}
                  disabled={isLoading}
                  aria-label="Rifresko te dhenat"
                  className="mt-4 h-11 w-full rounded-xl bg-sky-500/90 hover:bg-sky-400 text-white text-xs font-semibold uppercase tracking-widest transition-all disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                <span className={`material-symbols-outlined text-lg ${isLoading ? 'animate-spin' : ''}`}>sync</span>
                Rifresko te dhenat
              </button>
            </div>
          </div>

          <div className="relative z-10 mt-6 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
              <p className="text-[10px] uppercase tracking-[0.18em] font-semibold text-slate-400">Porosi te dorezuara</p>
              <p className="text-2xl md:text-3xl font-bold mt-1">{normalizedSales.length.toLocaleString()}</p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
              <p className="text-[10px] uppercase tracking-[0.18em] font-semibold text-slate-400">Volum total</p>
              <p className="text-2xl md:text-3xl font-bold mt-1">{allTimeTotals.count.toLocaleString()} njesi</p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
              <p className="text-[10px] uppercase tracking-[0.18em] font-semibold text-slate-400">Vlere totale</p>
              <p className="text-2xl md:text-3xl font-bold mt-1">
                {formatPriceALL(allTimeTotals.amount)}
              </p>
            </div>
          </div>
        </section>

        {error && (
          <div className="rounded-2xl border border-rose-400/30 bg-rose-500/10 text-rose-100 text-sm px-5 py-4">
            Lidhja me Supabase deshtoi: {error}
          </div>
        )}

        <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 md:gap-5">
          {metricCards.map((metric) => (
            <article
              key={metric.label}
              className="group relative overflow-hidden rounded-2xl border border-white/10 bg-white/[0.035] backdrop-blur-sm p-5 md:p-6 transition-all hover:-translate-y-0.5 hover:bg-white/[0.07]"
            >
              <div className="absolute inset-x-0 -top-10 mx-auto h-24 w-24 rounded-full bg-white/10 blur-3xl opacity-0 transition-opacity group-hover:opacity-100" />
              <div className="relative z-10 flex items-start justify-between">
                <div className={`size-12 rounded-xl ${metric.bg} ${metric.color} border border-white/10 flex items-center justify-center`}>
                  <span className="material-symbols-outlined !text-3xl">{metric.icon}</span>
                </div>
                <span className={`px-2.5 py-1 rounded-full text-[10px] font-semibold uppercase tracking-widest ${metric.bg} ${metric.color}`}>
                  {metric.trend}
                </span>
              </div>
              <p className="mt-5 text-[10px] uppercase tracking-[0.2em] font-semibold text-slate-400">{metric.label}</p>
              <h3 className="mt-1 text-3xl md:text-4xl font-bold tracking-tight">{metric.val}</h3>
            </article>
          ))}
        </section>

        <section className="grid grid-cols-1 xl:grid-cols-[minmax(0,2.1fr)_minmax(330px,1fr)] gap-6">
          <div className="rounded-[28px] border border-white/10 bg-[#0d1728]/90 backdrop-blur-sm p-5 md:p-7 shadow-[0_20px_60px_rgba(0,0,0,0.32)]">
            <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
              <div>
                <h2 className="text-2xl md:text-[28px] leading-tight font-bold">Performanca {salesViewLabel}</h2>
                <p className="mt-1 text-[11px] uppercase tracking-widest text-slate-400 font-bold">
                  Shitjet e dorezuara - {salesRangeLabel}
                </p>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5">
                <div className="flex gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] p-1.5">
                  {[
                    { key: 'daily' as SalesView, label: 'Ditore' },
                    { key: 'month_compare' as SalesView, label: 'Mujore' },
                    { key: 'year_compare' as SalesView, label: 'Vjetore' },
                  ].map((view) => (
                    <button
                      key={view.key}
                      onClick={() => setSalesView(view.key)}
                      className={`px-3 md:px-4 h-9 rounded-lg text-[10px] font-semibold uppercase tracking-widest transition-all ${
                        salesView === view.key ? 'bg-sky-500 text-white shadow-lg shadow-sky-900/40' : 'text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      {view.label}
                    </button>
                  ))}
                </div>

                <div className="flex gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] p-1.5">
                  <button
                    onClick={() => setSalesMetric('count')}
                    className={`px-3 md:px-4 h-9 rounded-lg text-[10px] font-semibold uppercase tracking-widest transition-all ${
                      salesMetric === 'count' ? 'bg-sky-500 text-white shadow-lg shadow-sky-900/40' : 'text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    Sasia
                  </button>
                  <button
                    onClick={() => setSalesMetric('value')}
                    className={`px-3 md:px-4 h-9 rounded-lg text-[10px] font-semibold uppercase tracking-widest transition-all ${
                      salesMetric === 'value' ? 'bg-sky-500 text-white shadow-lg shadow-sky-900/40' : 'text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    Vlera
                  </button>
                </div>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
                <p className="text-[10px] uppercase tracking-widest text-slate-400 font-semibold">Totali i pamjes</p>
                <p className="text-sm md:text-base font-semibold text-sky-300 mt-1">{metricFormatter(chartPrimaryTotal)}</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
                <p className="text-[10px] uppercase tracking-widest text-slate-400 font-semibold">Mesatarja / pike</p>
                <p className="text-sm md:text-base font-semibold text-cyan-300 mt-1">{metricFormatter(chartPrimaryAverage)}</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
                <p className="text-[10px] uppercase tracking-widest text-slate-400 font-semibold">
                  {salesView === 'month_compare' ? `${currentYear - 1} krahasim` : 'Piku'}
                </p>
                <p className="text-sm md:text-base font-semibold text-emerald-300 mt-1">
                  {salesView === 'month_compare'
                    ? metricFormatter(chartSecondaryTotal)
                    : chartPeak
                      ? `${chartPeak.label} (${metricFormatter(chartPeak.value)})`
                      : `0 ${metricUnit}`}
                </p>
                {chartComparison && (
                  <p className={`mt-1 text-[10px] uppercase tracking-widest font-semibold ${comparisonTone}`}>
                    {chartComparison.label}: {comparisonPrefix}
                    {chartComparison.percent.toFixed(1)}%
                  </p>
                )}
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
                <p className="text-[10px] uppercase tracking-widest text-slate-400 font-semibold">All time</p>
                <p className="text-sm md:text-base font-semibold text-slate-200 mt-1">
                  {salesMetric === 'value'
                    ? formatPriceALL(allTimeTotals.amount)
                    : `${allTimeTotals.count.toLocaleString()} njesi`}
                </p>
              </div>
            </div>

            <div className="mt-4 rounded-2xl border border-white/10 bg-[#091324]/80 p-3 md:p-4 min-h-[350px]">
              <div className="mb-3 flex flex-wrap items-center gap-4 text-[11px] font-bold text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2.5 rounded-full bg-sky-400" />
                  Aktuale
                </span>
                {salesView === 'month_compare' && (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-2.5 rounded-full bg-emerald-400" />
                    Viti i kaluar
                  </span>
                )}
              </div>

              {activeSeries.length === 0 || chartMaxValue === 0 ? (
                <div className="h-[350px] flex items-center justify-center text-slate-400 text-sm font-bold">
                  Nuk ka te dhena te mjaftueshme per grafikun e perzgjedhur.
                </div>
              ) : (
                <div className="overflow-x-auto no-scrollbar">
                  <div style={{ minWidth: `${chartMinWidth}px` }} className="w-full">
                    <svg viewBox={`0 0 ${CHART_FRAME.width} ${CHART_FRAME.height}`} className="h-[360px] w-full">
                      {yAxisTicks.map((tick, index) => (
                        <g key={`tick-${index}`}>
                          <line
                            x1={CHART_FRAME.left}
                            y1={tick.y}
                            x2={CHART_FRAME.width - CHART_FRAME.right}
                            y2={tick.y}
                            stroke="rgba(148,163,184,0.25)"
                            strokeDasharray="5 5"
                          />
                          <text x={CHART_FRAME.left - 10} y={tick.y + 4} textAnchor="end" fontSize="10" fill="#94a3b8">
                            {formatCompactValue(tick.value)}
                          </text>
                        </g>
                      ))}

                      {chartAreaPath && <path d={chartAreaPath} fill="rgba(56,189,248,0.16)" />}
                      {chartPrimaryPath && (
                        <path
                          d={chartPrimaryPath}
                          fill="none"
                          stroke="#38bdf8"
                          strokeWidth={3}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      )}
                      {salesView === 'month_compare' && chartSecondaryPath && (
                        <path
                          d={chartSecondaryPath}
                          fill="none"
                          stroke="#34d399"
                          strokeWidth={2.5}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      )}

                      {showPointDots &&
                        chartPrimaryPoints.map((point, index) => (
                          <circle key={`primary-dot-${index}`} cx={point.x} cy={point.y} r={3.4} fill="#38bdf8" />
                        ))}
                      {showPointDots &&
                        salesView === 'month_compare' &&
                        chartSecondaryPoints.map((point, index) => (
                          <circle key={`secondary-dot-${index}`} cx={point.x} cy={point.y} r={3.2} fill="#34d399" />
                        ))}

                      {chartPrimaryPoints.map((point, index) => {
                        if (index % xLabelStep !== 0 && index !== chartPrimaryPoints.length - 1) return null;
                        return (
                          <text
                            key={`x-label-${point.label}-${index}`}
                            x={point.x}
                            y={CHART_FRAME.height - 12}
                            textAnchor="middle"
                            fontSize="10"
                            fill="#94a3b8"
                          >
                            {point.label}
                          </text>
                        );
                      })}
                    </svg>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="space-y-6">
            <div className="rounded-[24px] border border-white/10 bg-[#0d1728]/90 backdrop-blur-sm p-5 md:p-6 shadow-[0_16px_45px_rgba(0,0,0,0.32)]">
              <h3 className="text-xl font-bold tracking-tight">Paneli i Kontrollit</h3>
              <p className="text-xs text-slate-400 mt-1">Qasje e shpejte tek modulet kryesore.</p>
              <div className="mt-4 space-y-3">
                <button
                  onClick={() => onNavigate(Page.ADMIN_INVENTORY)}
                  aria-label="Navigo tek inventari"
                  className="w-full rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3.5 text-left flex items-center justify-between hover:bg-sky-500/20 hover:border-sky-400/40 transition-all focus:outline-none focus:ring-2 focus:ring-sky-400"
                >
                  <span className="inline-flex items-center gap-3">
                    <span className="size-9 rounded-lg bg-sky-500/20 text-sky-300 flex items-center justify-center">
                      <span className="material-symbols-outlined">inventory_2</span>
                    </span>
                    <span>
                      <span className="block text-sm font-semibold">Inventari</span>
                      <span className="block text-[11px] text-slate-400">Menaxho stokun dhe produktet</span>
                    </span>
                  </span>
                  <span className="material-symbols-outlined text-slate-400">arrow_forward</span>
                </button>
                <button
                  onClick={() => onNavigate(Page.ADMIN_MERCHANTS)}
                  aria-label="Navigo tek porosite"
                  className="w-full rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3.5 text-left flex items-center justify-between hover:bg-indigo-500/20 hover:border-indigo-400/40 transition-all focus:outline-none focus:ring-2 focus:ring-indigo-400"
                >
                  <span className="inline-flex items-center gap-3">
                    <span className="size-9 rounded-lg bg-indigo-500/20 text-indigo-300 flex items-center justify-center">
                      <span className="material-symbols-outlined">receipt_long</span>
                    </span>
                    <span>
                      <span className="block text-sm font-semibold">Porosite</span>
                      <span className="block text-[11px] text-slate-400">Kontrollo statusin e klienteve</span>
                    </span>
                  </span>
                  <span className="material-symbols-outlined text-slate-400">arrow_forward</span>
                </button>
              </div>
            </div>

            <div className="rounded-[24px] border border-rose-400/20 bg-rose-950/20 p-5 md:p-6 shadow-[0_16px_45px_rgba(0,0,0,0.32)]">
              <div className="flex items-center gap-3 mb-4">
                <div className="size-10 rounded-xl bg-rose-500/20 text-rose-300 flex items-center justify-center">
                  <span className="material-symbols-outlined">priority_high</span>
                </div>
                <div>
                  <h3 className="text-lg font-bold text-rose-100">Sinjalet e Stokut</h3>
                  <p className="text-[11px] text-rose-200/80">Nivelet kritike qe kerkojne veprim.</p>
                </div>
              </div>

              <div className="space-y-2.5">
                {alerts.map((item) => (
                  <div key={item.id} className="rounded-xl border border-white/10 bg-white/5 px-4 py-3 flex items-center justify-between">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-white truncate">{item.name}</p>
                      <span className={`inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-widest ${item.status === 'KRITIKE' ? 'bg-rose-500/20 text-rose-200' : 'bg-amber-500/20 text-amber-200'}`}>
                        {item.status}
                      </span>
                    </div>
                    <div className="text-right ml-3">
                      <p className="text-xl font-bold text-white">{item.qty}</p>
                      <p className="text-[9px] uppercase tracking-wider text-slate-400 font-semibold">Sasia</p>
                    </div>
                  </div>
                ))}
                {alerts.length === 0 && (
                  <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-6 text-sm text-slate-300">
                    Nuk ka produkte ne nivel kritik.
                  </div>
                )}
              </div>

              <button
                onClick={() => onNavigate(Page.ADMIN_INVENTORY)}
                aria-label="Perditeso stokun"
                className="mt-4 w-full h-11 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-semibold uppercase tracking-[0.18em] transition-all focus:outline-none focus:ring-2 focus:ring-rose-400"
              >
                Perditeso Stokun
              </button>
            </div>
          </div>
        </section>

        <footer className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 md:px-5 py-3.5 flex flex-col md:flex-row justify-between items-start md:items-center gap-3 text-slate-400">
          <div className="flex items-center gap-2.5 text-[11px] font-bold">
            <span className={`size-2 rounded-full ${systemStatusDot} ${error ? '' : 'animate-pulse'}`} />
            <span>{lastSync ? `${lastSync.toLocaleTimeString()} - Supabase sync OK` : 'Duke pritur sinkronizimin...'}</span>
          </div>
          <div className="inline-flex items-center gap-2 text-[10px] uppercase tracking-[0.2em] font-semibold">
            <span>Nuvetia Enterprise v2026.4</span>
            <span className="material-symbols-outlined text-sm">security</span>
          </div>
        </footer>
      </div>
    </main>
  );
};

export default AdminDashboard;
