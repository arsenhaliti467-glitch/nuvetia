import React, { useEffect, useMemo, useState } from 'react';
import { BRANDS } from '../constants';
import { OrderItem, Page } from '../types';
import { fetchProducts, LocalProduct, subscribeToProducts } from '../lib/products';
import { getExchangeRate, getExchangeRateALLtoEUR, formatPriceEUR, formatPriceALL, EXCHANGE_RATE_ALL_TO_EUR, FIXED_EUR_TO_ALL_RATE } from '../lib';

interface CatalogProps {
  orderItems: OrderItem[];
  setOrderItems: React.Dispatch<React.SetStateAction<OrderItem[]>>;
  onNavigate: (page: Page) => void;
  updateQuantity?: (productId: string, quantity: number) => void;
}

const ALL_BRANDS_LABEL = 'Te Gjitha Markat';

type StockFilter = 'all' | 'in_stock' | 'low_stock' | 'out_of_stock';
type SortMode = 'featured' | 'name_asc' | 'price_asc' | 'price_desc' | 'stock_desc';

const formatDualPrice = (allValue: number, rate: number): string => {
  const eur = formatPriceEUR(allValue);
  const all = formatPriceALL(allValue);
  return `${eur} / ${all}`;
};

const Catalog: React.FC<CatalogProps> = ({ orderItems, setOrderItems, onNavigate }) => {
  const [products, setProducts] = useState<LocalProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedBrand, setSelectedBrand] = useState(ALL_BRANDS_LABEL);
  const [stockFilter, setStockFilter] = useState<StockFilter>('all');
  const [sortMode, setSortMode] = useState<SortMode>('featured');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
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

  useEffect(() => {
    const loadProducts = async () => {
      try {
        setLoading(true);
        setError(null);
        const data = await fetchProducts();
        setProducts(data);
      } catch (err) {
        console.error('Error loading products:', err);
        setError('Deshtoi ngarkimi i produkteve. Ju lutem provoni perseri.');
      } finally {
        setLoading(false);
      }
    };

    void loadProducts();

    const subscription = subscribeToProducts((updatedProducts) => {
      setProducts(updatedProducts);
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  const updateQuantityDelta = (product: LocalProduct, delta: number) => {
    setOrderItems((prev) => {
      const existing = prev.find((item) => item.product.id === product.id);
      if (existing) {
        const newQty = Math.max(0, existing.quantity + delta);
        if (newQty === 0) return prev.filter((item) => item.product.id !== product.id);
        return prev.map((item) => (item.product.id === product.id ? { ...item, quantity: newQty } : item));
      }
      if (delta > 0) return [...prev, { product, quantity: delta }];
      return prev;
    });
  };

  // Handle direct quantity input with validation
  const handleQuantityInput = (product: LocalProduct, value: string) => {
    // Remove any non-numeric characters except digits
    const cleaned = value.replace(/[^0-9]/g, '');

    if (cleaned === '') {
      // If empty, remove the item
      setOrderItems((prev) => prev.filter((item) => item.product.id !== product.id));
      return;
    }

    // Parse as integer
    const numValue = parseInt(cleaned, 10);

    if (isNaN(numValue)) {
      return;
    }

    // If 0, remove the item entirely
    if (numValue === 0) {
      setOrderItems((prev) => prev.filter((item) => item.product.id !== product.id));
      return;
    }

    // If negative, reset to minimum (1)
    const validatedQty = Math.max(1, numValue);

    // Keep add/update/remove behavior local so typing works even when item is not yet in orderItems.
    setOrderItems((prev) => {
      const existing = prev.find((item) => item.product.id === product.id);
      if (existing) {
        return prev.map((item) => (item.product.id === product.id ? { ...item, quantity: validatedQty } : item));
      }
      return [...prev, { product, quantity: validatedQty }];
    });
  };

  const totalItems = orderItems.reduce((acc, item) => acc + item.quantity, 0);
  const estimatedTotal = orderItems.reduce((acc, item) => acc + item.product.price * item.quantity, 0);

  const stockStats = useMemo(() => {
    let outOfStock = 0;
    let lowStock = 0;
    let inStock = 0;

    products.forEach((product) => {
      if (product.stock <= 0) {
        outOfStock += 1;
        return;
      }

      const threshold = product.lowStockThreshold || 10;
      if (product.stock < threshold) {
        lowStock += 1;
      } else {
        inStock += 1;
      }
    });

    return {
      total: products.length,
      outOfStock,
      lowStock,
      inStock,
    };
  }, [products]);

  const filteredProducts = useMemo(() => {
    const lowerSearch = searchTerm.toLowerCase().trim();

    const byFilters = products.filter((product) => {
      const matchesSearch =
        !lowerSearch ||
        product.name.toLowerCase().includes(lowerSearch) ||
        String(product.barcode || '').toLowerCase().includes(lowerSearch);
      const matchesBrand = selectedBrand === ALL_BRANDS_LABEL || product.brand === selectedBrand;

      if (!matchesSearch || !matchesBrand) return false;

      const threshold = product.lowStockThreshold || 10;
      if (stockFilter === 'in_stock') return product.stock >= threshold;
      if (stockFilter === 'low_stock') return product.stock > 0 && product.stock < threshold;
      if (stockFilter === 'out_of_stock') return product.stock <= 0;
      return true;
    });

    const sorted = [...byFilters];
    switch (sortMode) {
      case 'name_asc':
        sorted.sort((a, b) => a.name.localeCompare(b.name));
        break;
      case 'price_asc':
        sorted.sort((a, b) => a.price - b.price);
        break;
      case 'price_desc':
        sorted.sort((a, b) => b.price - a.price);
        break;
      case 'stock_desc':
        sorted.sort((a, b) => b.stock - a.stock);
        break;
      default:
        break;
    }

    return sorted;
  }, [products, searchTerm, selectedBrand, stockFilter, sortMode]);

  const hasActiveFilters =
    searchTerm.trim().length > 0 || selectedBrand !== ALL_BRANDS_LABEL || stockFilter !== 'all' || sortMode !== 'featured';

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center bg-slate-50 px-4">
        <div className="w-full max-w-2xl rounded-lg border border-slate-200 bg-white p-10 text-center shadow-sm">
          <div className="mx-auto mb-4 h-12 w-12 rounded-full border-4 border-primary/20 border-t-primary animate-spin"></div>
          <h1 className="text-2xl font-bold text-slate-900">Katalogu i Produkteve</h1>
          <p className="mt-2 text-sm text-slate-500">Duke ngarkuar produktet...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex-1 flex items-center justify-center bg-slate-50 px-4">
        <div className="w-full max-w-2xl rounded-lg border border-red-200 bg-white p-10 text-center shadow-sm">
          <span className="material-symbols-outlined text-red-500 text-5xl">error_outline</span>
          <h1 className="mt-3 text-2xl font-bold text-slate-900">Katalogu i Produkteve</h1>
          <p className="mt-2 text-sm text-red-600">{error}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col bg-slate-50">
      <main className="flex-1 px-4 md:px-8 py-6">
        <div className="max-w-[1400px] mx-auto space-y-5 pb-32">
          <section className="rounded-lg border border-slate-200 bg-white p-6 md:p-8 shadow-sm">
            <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6">
              <div>
                <p className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-1 text-[10px] font-semibold uppercase tracking-widest text-primary">
                  <span className="material-symbols-outlined !text-sm">storefront</span>
                  Catalog
                </p>
                <h1 className="mt-3 text-3xl md:text-4xl font-bold tracking-tight text-slate-900">Katalogu i Produkteve</h1>
                <p className="mt-2 text-sm md:text-base text-slate-500 font-medium">
                  Kerko shpejt, filtro me sakte dhe shto produktet ne porosi pa humbur kohe.
                </p>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-3">
                  <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-500">Produkte</p>
                  <p className="text-xl font-bold text-slate-900">{stockStats.total}</p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-3">
                  <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-500">Ne stok</p>
                  <p className="text-xl font-bold text-slate-900">{stockStats.inStock}</p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-amber-50 px-3 py-3">
                  <p className="text-[10px] font-semibold uppercase tracking-widest text-amber-700">Stok i ulet</p>
                  <p className="text-xl font-bold text-amber-700">{stockStats.lowStock}</p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-red-50 px-3 py-3">
                  <p className="text-[10px] font-semibold uppercase tracking-widest text-red-700">Pa stok</p>
                  <p className="text-xl font-bold text-red-700">{stockStats.outOfStock}</p>
                </div>
              </div>
            </div>
          </section>

          <section className="rounded-lg border border-slate-200 bg-white p-4 md:p-5 shadow-sm">
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
              <div className="xl:col-span-4 relative group">
                <span className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-primary transition-colors">
                  search
                </span>
                <input
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full h-12 rounded-lg border border-slate-200 bg-white pl-12 pr-4 text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-4 focus:ring-primary/10 focus:border-primary transition-all"
                  placeholder="Kerko me emer ose barkod..."
                  aria-label="Kerko produkte"
                />
              </div>

              <div className="xl:col-span-2">
                <select
                  value={selectedBrand}
                  onChange={(e) => setSelectedBrand(e.target.value)}
                  className="w-full h-12 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold uppercase tracking-wider text-slate-500 focus:outline-none focus:ring-4 focus:ring-primary/10 focus:border-primary"
                  aria-label="Filtro sipas markes"
                >
                  <option>{ALL_BRANDS_LABEL}</option>
                  {BRANDS.map((brand) => (
                    <option key={brand}>{brand}</option>
                  ))}
                </select>
              </div>

              <div className="xl:col-span-2">
                <select
                  value={stockFilter}
                  onChange={(e) => setStockFilter(e.target.value as StockFilter)}
                  className="w-full h-12 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold uppercase tracking-wider text-slate-500 focus:outline-none focus:ring-4 focus:ring-primary/10 focus:border-primary"
                  aria-label="Filtro sipas stokut"
                >
                  <option value="all">Te gjitha stoket</option>
                  <option value="in_stock">Ne stok</option>
                  <option value="low_stock">Stok i ulet</option>
                  <option value="out_of_stock">Pa stok</option>
                </select>
              </div>

              <div className="xl:col-span-2">
                <select
                  value={sortMode}
                  onChange={(e) => setSortMode(e.target.value as SortMode)}
                  className="w-full h-12 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold uppercase tracking-wider text-slate-500 focus:outline-none focus:ring-4 focus:ring-primary/10 focus:border-primary"
                  aria-label="Rendit produktet"
                >
                  <option value="featured">Renditje baze</option>
                  <option value="name_asc">Emri A-Z</option>
                  <option value="price_asc">Cmimi me i ulet</option>
                  <option value="price_desc">Cmimi me i larte</option>
                  <option value="stock_desc">Stoku me i larte</option>
                </select>
              </div>

              <div className="xl:col-span-2 flex gap-2">
                <div className="flex-1 rounded-lg border border-slate-200 bg-slate-50 p-1 flex">
                  <button
                    onClick={() => setViewMode('grid')}
                    className={`h-10 flex-1 rounded-lg transition-all flex items-center justify-center focus:outline-none focus:ring-2 focus:ring-primary/30 ${
                      viewMode === 'grid' ? 'bg-primary text-white shadow-sm' : 'text-slate-500 hover:text-slate-900'
                    }`}
                    aria-label="Shfaq si grid"
                    aria-pressed={viewMode === 'grid'}
                  >
                    <span className="material-symbols-outlined">grid_view</span>
                  </button>
                  <button
                    onClick={() => setViewMode('list')}
                    className={`h-10 flex-1 rounded-lg transition-all flex items-center justify-center focus:outline-none focus:ring-2 focus:ring-primary/30 ${
                      viewMode === 'list' ? 'bg-primary text-white shadow-sm' : 'text-slate-500 hover:text-slate-900'
                    }`}
                    aria-label="Shfaq si liste"
                    aria-pressed={viewMode === 'list'}
                  >
                    <span className="material-symbols-outlined">table_rows</span>
                  </button>
                </div>

                <button
                  onClick={() => {
                    setSearchTerm('');
                    setSelectedBrand(ALL_BRANDS_LABEL);
                    setStockFilter('all');
                    setSortMode('featured');
                  }}
                  disabled={!hasActiveFilters}
                  className="h-12 px-4 rounded-lg border border-slate-200 bg-white text-xs font-semibold uppercase tracking-wider text-slate-500 hover:text-primary hover:border-primary disabled:opacity-50 disabled:cursor-not-allowed transition-all focus:outline-none focus:ring-2 focus:ring-primary/30"
                  aria-label="Pastro filtrat"
                >
                  Pastro
                </button>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] font-semibold text-slate-500">
                <span className="material-symbols-outlined !text-sm">inventory_2</span>
                {filteredProducts.length} produkte ne shfaqje
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] font-semibold text-slate-500">
                <span className="material-symbols-outlined !text-sm">sell</span>
                {BRANDS.length} marka
              </span>
            </div>
          </section>

          {filteredProducts.length === 0 && (
            <section className="rounded-lg border border-slate-200 bg-white p-16 text-center shadow-sm">
              <div className="mx-auto mb-4 size-16 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center">
                <span className="material-symbols-outlined text-4xl">search_off</span>
              </div>
              <h3 className="text-xl font-bold text-slate-900">Nuk u gjeten produkte</h3>
              <p className="mt-1 text-sm text-slate-500">Rregullo filtrat ose kerkimin dhe provo perseri.</p>
            </section>
          )}

          {viewMode === 'grid' && filteredProducts.length > 0 && (
            <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4 md:gap-5">
              {filteredProducts.map((product) => {
                const quantity = orderItems.find((item) => item.product.id === product.id)?.quantity || 0;
                const isOutOfStock = product.stock <= 0;
                const threshold = product.lowStockThreshold || 10;
                const isLowStock = !isOutOfStock && product.stock < threshold;

                return (
                  <article
                    key={product.id}
                    className="rounded-lg border border-slate-200 bg-white overflow-hidden shadow-sm hover:shadow-md transition-all duration-200"
                  >
                    <div className="p-4 pb-3">
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <span className="rounded-full bg-primary/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-widest text-primary">
                          {product.brand}
                        </span>
                        {isOutOfStock ? (
                          <span className="rounded-full bg-red-100 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-widest text-red-700">
                            Pa stok
                          </span>
                        ) : isLowStock ? (
                          <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-widest text-amber-700">
                            Stok i ulet
                          </span>
                        ) : (
                          <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-widest text-emerald-700">
                            Ne stok
                          </span>
                        )}
                      </div>

                      <div className="aspect-[4/3] rounded-lg border border-slate-100 bg-slate-50 flex items-center justify-center overflow-hidden">
                        {(product as any).image ? (
                          <img
                            src={(product as any).image}
                            alt={product.name}
                            className="size-full object-cover transition-transform duration-300 hover:scale-105"
                            loading="lazy"
                          />
                        ) : (
                          <span className="material-symbols-outlined text-slate-300 !text-6xl">inventory_2</span>
                        )}
                      </div>

                      <div className="mt-4 space-y-1">
                        <h3 className="font-bold text-slate-900 leading-tight line-clamp-2 min-h-[2.6rem]">{product.name}</h3>
                        <p className="text-[11px] font-mono text-slate-400">{product.barcode || 'N/A'}</p>
                        <p className="text-xs font-semibold text-slate-500">Stoku aktual: {product.stock}</p>
                      </div>
                    </div>

                    <div className="border-t border-slate-100 bg-slate-50 px-4 py-3">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-500">Cmimi</p>
                          <p className="text-xl font-bold text-slate-900">{formatDualPrice(product.price, exchangeRate)}</p>
                          {quantity > 0 && <p className="text-[11px] font-semibold text-primary">Subtotal: {formatDualPrice(quantity * product.price, exchangeRate)}</p>}
                        </div>

                        <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white p-1.5">
                          <button
                            onClick={() => updateQuantityDelta(product, -1)}
                            disabled={quantity === 0}
                            className="size-8 rounded-lg border border-transparent text-slate-500 hover:text-red-600 hover:bg-red-50 disabled:opacity-35 transition-all flex items-center justify-center focus:outline-none focus:ring-2 focus:ring-red-400/30"
                            aria-label="Ule sasine"
                          >
                            <span className="material-symbols-outlined text-lg">remove</span>
                          </button>
                          <input
                            type="text"
                            inputMode="numeric"
                            pattern="[0-9]*"
                            value={quantity}
                            onChange={(e) => handleQuantityInput(product, e.target.value)}
                            onBlur={(e) => {
                              // Keep 0 as a valid "not selected" state; only sanitize invalid text.
                              const cleaned = e.target.value.replace(/[^0-9]/g, '');
                              const numValue = parseInt(cleaned, 10);
                              if (!cleaned || isNaN(numValue)) {
                                handleQuantityInput(product, '0');
                              }
                            }}
                            className="w-12 h-8 md:h-8 min-h-[44px] text-center text-sm font-bold text-slate-900 bg-transparent border-0 focus:outline-none focus:ring-2 focus:ring-primary/30 rounded"
                            aria-label="Sasia"
                          />
                          <button
                            onClick={() => updateQuantityDelta(product, 1)}
                            disabled={isOutOfStock}
                            className="size-8 rounded-lg bg-primary text-white hover:bg-blue-600 disabled:opacity-40 transition-all flex items-center justify-center focus:outline-none focus:ring-2 focus:ring-primary/30"
                            aria-label="Rrit sasine"
                          >
                            <span className="material-symbols-outlined text-lg">add</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </section>
          )}

          {viewMode === 'list' && filteredProducts.length > 0 && (
            <section className="rounded-lg border border-slate-200 bg-white shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1100px] text-left">
                  <thead className="bg-slate-50 border-b border-slate-200">
                    <tr>
                      <th className="px-5 py-4 text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-500">Produkti</th>
                      <th className="px-5 py-4 text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-500">Marka</th>
                      <th className="px-5 py-4 text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-500 text-center">Stoku</th>
                      <th className="px-5 py-4 text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-500 text-right">Cmimi</th>
                      <th className="px-5 py-4 text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-500 text-right">Sasia</th>
                      <th className="px-5 py-4 text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-500 text-right">Subtotal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredProducts.map((product) => {
                      const quantity = orderItems.find((item) => item.product.id === product.id)?.quantity || 0;
                      const isOutOfStock = product.stock <= 0;
                      const threshold = product.lowStockThreshold || 10;
                      const isLowStock = !isOutOfStock && product.stock < threshold;

                      return (
                        <tr key={product.id} className="hover:bg-slate-50 transition-colors">
                          <td className="px-5 py-4">
                            <div className="flex items-center gap-3">
                              <div className="size-12 rounded-lg bg-slate-100 border border-slate-200 shrink-0 flex items-center justify-center overflow-hidden">
                                {(product as any).image ? (
                                  <img
                                    src={(product as any).image}
                                    alt={product.name}
                                    className="size-full object-cover"
                                    loading="lazy"
                                  />
                                ) : (
                                  <span className="material-symbols-outlined text-slate-400">package_2</span>
                                )}
                              </div>
                              <div className="min-w-0">
                                <p className="font-bold text-slate-900 truncate">{product.name}</p>
                                <p className="text-[11px] font-mono text-slate-400">{product.barcode || 'N/A'}</p>
                              </div>
                            </div>
                          </td>
                          <td className="px-5 py-4">
                            <span className="rounded-full bg-primary/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-widest text-primary">
                              {product.brand}
                            </span>
                          </td>
                          <td className="px-5 py-4 text-center">
                            {isOutOfStock ? (
                              <span className="rounded-full bg-red-100 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-widest text-red-700">
                                Pa stok
                              </span>
                            ) : isLowStock ? (
                              <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-widest text-amber-700">
                                {product.stock}
                              </span>
                            ) : (
                              <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-widest text-emerald-700">
                                {product.stock}
                              </span>
                            )}
                          </td>
                          <td className="px-5 py-4 text-right text-sm font-bold text-slate-900 whitespace-nowrap">
                            {formatDualPrice(product.price, exchangeRate)}
                          </td>
                          <td className="px-5 py-4 text-right">
                            <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white p-1.5">
                              <button
                                onClick={() => updateQuantityDelta(product, -1)}
                                disabled={quantity === 0}
                                className="size-8 rounded-lg border border-transparent text-slate-500 hover:text-red-600 hover:bg-red-50 disabled:opacity-35 transition-all flex items-center justify-center focus:outline-none focus:ring-2 focus:ring-red-400/30"
                                aria-label="Ule sasine"
                              >
                                <span className="material-symbols-outlined text-base">remove</span>
                              </button>
                              <input
                                type="text"
                                inputMode="numeric"
                                pattern="[0-9]*"
                                value={quantity}
                                onChange={(e) => handleQuantityInput(product, e.target.value)}
                                onBlur={(e) => {
                                  // Keep 0 as a valid "not selected" state; only sanitize invalid text.
                                  const cleaned = e.target.value.replace(/[^0-9]/g, '');
                                  const numValue = parseInt(cleaned, 10);
                                  if (!cleaned || isNaN(numValue)) {
                                    handleQuantityInput(product, '0');
                                  }
                                }}
                                className="w-12 h-8 md:h-8 min-h-[44px] text-center text-sm font-bold text-slate-900 bg-transparent border-0 focus:outline-none focus:ring-2 focus:ring-primary/30 rounded"
                                aria-label="Sasia"
                              />
                              <button
                                onClick={() => updateQuantityDelta(product, 1)}
                                disabled={isOutOfStock}
                                className="size-8 rounded-lg bg-primary text-white hover:bg-blue-600 disabled:opacity-40 transition-all flex items-center justify-center focus:outline-none focus:ring-2 focus:ring-primary/30"
                                aria-label="Rrit sasine"
                              >
                                <span className="material-symbols-outlined text-base">add</span>
                              </button>
                            </div>
                          </td>
                          <td className="px-5 py-4 text-right text-sm font-bold text-primary whitespace-nowrap">
                            {formatDualPrice(quantity * product.price, exchangeRate)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      </main>

      {totalItems > 0 && (
        <div className="fixed bottom-5 left-1/2 z-40 w-full max-w-[1050px] -translate-x-1/2 px-4">
          <div className="rounded-lg border border-slate-200 bg-white p-4 md:p-5 shadow-[0_20px_45px_-20px_rgba(17,24,39,0.35)]">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="flex flex-wrap items-center gap-3 md:gap-5">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-500">Artikuj ne porosi</p>
                  <p className="text-2xl font-bold text-slate-900">
                    {totalItems} <span className="text-xs font-semibold uppercase text-slate-500">njesi</span>
                  </p>
                </div>
                <div className="hidden sm:block h-10 w-px bg-slate-200"></div>
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-500">Vlera totale</p>
                  <p className="text-2xl md:text-3xl font-bold text-primary">{formatDualPrice(estimatedTotal, exchangeRate)}</p>
                </div>
              </div>

              <button
                onClick={() => onNavigate(Page.CHECKOUT)}
                className="h-12 md:h-14 px-7 md:px-8 rounded-lg bg-primary text-white font-semibold text-sm md:text-base hover:bg-blue-600 transition-all shadow-lg shadow-primary/25 flex items-center justify-center gap-2 focus:outline-none focus:ring-2 focus:ring-primary/30"
                aria-label="Vazhdo te Arka"
              >
                Vazhdo te Arka
                <span className="material-symbols-outlined text-lg">arrow_forward</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Catalog;
