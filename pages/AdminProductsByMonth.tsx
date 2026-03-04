import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';

interface ProductMonthRow {
  id: string;
  name: string;
  created_at: string;
  image_url: string | null;
}

interface MonthBucket {
  monthIndex: number;
  monthName: string;
  products: ProductMonthRow[];
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const MIN_YEAR = 2026;
const MAX_YEAR = 2036;

const AdminProductsByMonth: React.FC = () => {
  const currentYear = new Date().getFullYear();
  const [selectedYear, setSelectedYear] = useState<number>(
    Math.min(MAX_YEAR, Math.max(MIN_YEAR, currentYear))
  );
  const [selectedMonth, setSelectedMonth] = useState<number>(new Date().getMonth());
  const [products, setProducts] = useState<ProductMonthRow[]>([]);
  const [productQuantities, setProductQuantities] = useState<Record<string, number>>({});
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const yearOptions = useMemo(() => {
    const years: number[] = [];
    for (let year = MAX_YEAR; year >= MIN_YEAR; year -= 1) {
      years.push(year);
    }
    return years;
  }, []);

  const fetchInventoryTotals = useCallback(async (productIds: string[]) => {
    if (productIds.length === 0) return {} as Record<string, number>;

    const totals: Record<string, number> = {};
    const chunkSize = 500;

    for (let i = 0; i < productIds.length; i += chunkSize) {
      const chunk = productIds.slice(i, i + chunkSize);
      const { data: inventoryRows, error: invError } = await supabase
        .from('inventory')
        .select('product_id,quantity_available')
        .in('product_id', chunk);

      if (invError) throw invError;

      (inventoryRows || []).forEach((row: any) => {
        const productId = String(row.product_id || '');
        if (!productId) return;
        totals[productId] = (totals[productId] || 0) + Number(row.quantity_available || 0);
      });
    }

    return totals;
  }, []);

  const fetchProductsByYear = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    setProductQuantities({});

    try {
      const start = `${selectedYear}-01-01T00:00:00.000Z`;
      const end = `${selectedYear + 1}-01-01T00:00:00.000Z`;

      const { data, error: fetchError } = await supabase
        .from('products')
        .select('id,name,created_at,image_url')
        .gte('created_at', start)
        .lt('created_at', end)
        .order('created_at', { ascending: false })
        .limit(5000);

      if (fetchError) throw fetchError;
      const productRows = (data || []) as ProductMonthRow[];
      setProducts(productRows);

      const totals = await fetchInventoryTotals(productRows.map((p) => p.id));
      setProductQuantities(totals);
    } catch (err: any) {
      console.error('Error loading products by month:', err);
      setError(err?.message || 'Deshtoi ngarkimi i produkteve sipas muajve.');
    } finally {
      setIsLoading(false);
    }
  }, [fetchInventoryTotals, selectedYear]);

  useEffect(() => {
    void fetchProductsByYear();
  }, [fetchProductsByYear]);

  const monthBuckets = useMemo<MonthBucket[]>(() => {
    const buckets: MonthBucket[] = MONTH_NAMES.map((monthName, monthIndex) => ({
      monthIndex,
      monthName,
      products: [],
    }));

    products.forEach((product) => {
      const date = new Date(product.created_at);
      if (Number.isNaN(date.getTime())) return;
      const monthIndex = date.getMonth();
      if (monthIndex >= 0 && monthIndex <= 11) {
        buckets[monthIndex].products.push(product);
      }
    });

    return buckets;
  }, [products]);

  const stats = useMemo(() => {
    const total = products.length;
    const activeMonths = monthBuckets.filter((bucket) => bucket.products.length > 0).length;
    const maxMonth = monthBuckets.reduce(
      (max, bucket) => (bucket.products.length > max.products.length ? bucket : max),
      monthBuckets[0]
    );

    return {
      total,
      activeMonths,
      topMonth: maxMonth?.monthName || '-',
      topMonthCount: maxMonth?.products.length || 0,
    };
  }, [products, monthBuckets]);

  const selectedMonthBucket = useMemo<MonthBucket>(
    () =>
      monthBuckets[selectedMonth] || {
        monthIndex: selectedMonth,
        monthName: MONTH_NAMES[selectedMonth] || 'Month',
        products: [],
      },
    [monthBuckets, selectedMonth]
  );

  const selectedMonthTotalQuantity = useMemo(
    () =>
      selectedMonthBucket.products.reduce(
        (sum, product) => sum + (productQuantities[product.id] || 0),
        0
      ),
    [productQuantities, selectedMonthBucket]
  );

  return (
    <main className="flex-1 bg-slate-50 p-4 md:p-8 lg:p-12">
      <div className="max-w-[1700px] mx-auto space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold text-slate-900">Produktet Sipas Muajve</h1>
            <p className="text-slate-500 mt-1">
              Te gjitha produktet e shtuara ne muajt January - December.
            </p>
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-widest text-slate-500 mb-1">Viti</label>
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(Number(e.target.value))}
                className="h-10 px-3 rounded-lg bg-white border border-slate-200 text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                aria-label="Zgjedh vitin"
              >
                {yearOptions.map((year) => (
                  <option key={year} value={year}>
                    {year}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-widest text-slate-500 mb-1">Muaji</label>
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(Number(e.target.value))}
                className="h-10 px-3 rounded-lg bg-white border border-slate-200 text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                aria-label="Zgjedh muajin"
              >
                {MONTH_NAMES.map((monthName, monthIndex) => (
                  <option key={monthName} value={monthIndex}>
                    {monthName}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="bg-white rounded-lg p-5 border border-slate-200 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-widest text-slate-500">Total Produkte</p>
            <p className="text-2xl font-bold text-slate-900 mt-2">{stats.total}</p>
          </div>
          <div className="bg-white rounded-lg p-5 border border-slate-200 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-widest text-slate-500">Muaji i Zgjedhur</p>
            <p className="text-2xl font-bold text-slate-900 mt-2">{selectedMonthBucket.products.length}</p>
          </div>
          <div className="bg-white rounded-lg p-5 border border-slate-200 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-widest text-slate-500">Sasia Totale (Mag + Store)</p>
            <p className="text-2xl font-bold text-slate-900 mt-2">{selectedMonthTotalQuantity}</p>
          </div>
        </div>

        {error && (
          <div className="bg-red-50 text-red-600 text-sm p-4 rounded-lg border border-red-200">{error}</div>
        )}

        {isLoading ? (
          <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-14 flex items-center justify-center">
            <div className="flex items-center gap-3 text-slate-500">
              <span className="material-symbols-outlined animate-spin">sync</span>
              <span>Duke ngarkuar produktet...</span>
            </div>
          </div>
        ) : (
          <section className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden">
            <header className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
                {selectedMonthBucket.monthName} {selectedYear}
              </h2>
              <div className="text-right">
                <div className="text-xs font-semibold text-primary">{selectedMonthBucket.products.length} produkte</div>
                <div className="text-[11px] font-medium text-slate-500">{selectedMonthTotalQuantity} sasi</div>
              </div>
            </header>
            <div className="p-3 space-y-2 max-h-[520px] overflow-y-auto">
              {selectedMonthBucket.products.length === 0 ? (
                <p className="text-xs text-slate-400 px-1 py-2">Nuk ka produkte ne kete muaj.</p>
              ) : (
                selectedMonthBucket.products.map((product) => (
                  <div key={product.id} className="flex items-center gap-3 p-2 rounded-lg hover:bg-slate-50 transition-colors">
                    {product.image_url ? (
                      <img
                        src={product.image_url}
                        alt={product.name}
                        className="w-10 h-10 rounded-lg object-cover border border-slate-200"
                        loading="lazy"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400">
                        <span className="material-symbols-outlined text-base">image</span>
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">{product.name}</p>
                      <p className="text-[11px] text-slate-500">
                        {new Date(product.created_at).toLocaleDateString()}
                      </p>
                    </div>
                    <div className="ml-auto text-right">
                      <p className="text-sm font-bold text-primary">{productQuantities[product.id] || 0}</p>
                      <p className="text-[10px] uppercase tracking-wider text-slate-400">Sasia</p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        )}
      </div>
    </main>
  );
};

export default AdminProductsByMonth;
