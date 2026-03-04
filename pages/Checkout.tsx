
import React, { useState, useEffect } from 'react';
import { OrderItem, Page, Product, User } from '../types';
import { createOrder } from '../lib/orders';
import { getExchangeRate, getExchangeRateALLtoEUR, formatPriceEUR, formatPriceALL, EXCHANGE_RATE_ALL_TO_EUR, FIXED_EUR_TO_ALL_RATE } from '../lib';

// UUID validation helper function
function isValidUUID(id: string): boolean {
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  return uuidRegex.test(id);
}

interface CheckoutProps {
  orderItems: OrderItem[];
  setOrderItems: React.Dispatch<React.SetStateAction<OrderItem[]>>;
  onNavigate: (page: Page, orderId?: string) => void;
  user?: User;
}

const Checkout: React.FC<CheckoutProps> = ({ orderItems, setOrderItems, onNavigate, user }) => {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exchangeRate, setExchangeRate] = useState<number>(EXCHANGE_RATE_ALL_TO_EUR);
  const [currency, setCurrency] = useState<'EUR' | 'ALL'>(
    () => (typeof window !== 'undefined' ? (localStorage.getItem('checkout_currency') as 'EUR' | 'ALL') || 'EUR' : 'EUR')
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
      localStorage.setItem('checkout_currency', newCurrency);
    }
  };

  // Format price based on selected currency (input is now in ALL)
  const formatPrice = (allAmount: number): string => {
    if (currency === 'EUR') {
      return formatPriceEUR(allAmount);
    }
    return formatPriceALL(allAmount);
  };
  
  // Customer contact form state
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  
  // Validation for form fields
  const isPhoneValid = customerPhone.trim().length >= 6;
  const isAddressValid = customerAddress.trim().length >= 5;
  const isFormValid = isPhoneValid && isAddressValid;
  
  const updateQuantity = (productId: string, delta: number) => {
    setOrderItems(prev => {
      const existing = prev.find(item => item.product.id === productId);
      if (existing) {
        const newQty = Math.max(0, existing.quantity + delta);
        if (newQty === 0) return prev.filter(item => item.product.id !== productId);
        return prev.map(item => item.product.id === productId ? { ...item, quantity: newQty } : item);
      }
      return prev;
    });
  };

  const subtotal = orderItems.reduce((acc, curr) => acc + (curr.product.price * curr.quantity), 0);
  const grandTotal = subtotal;

  const handlePlaceOrder = async () => {
    // Validate user exists and has required fields
    if (!user || !user.email || !user.id) {
      setError('Ju duhet të jeni i kyçur për të kryer porosinë.');
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      // Use user.name from Auth (simplified user object) or fall back to email
      const customerName = user.name || user.email;

      const result = await createOrder({
        userId: user.id,
        customerName: customerName,
        customerEmail: user.email,
        customerPhone: customerPhone,
        customerAddress: customerAddress,
        items: orderItems.map(item => ({
          productId: item.product.id,
          productName: item.product.name,
          quantity: item.quantity,
          price: item.product.price,
        })),
        subtotal: subtotal,
        totalAmount: grandTotal,
      });

      if (result.success && result.orderId) {
        // Keep items for Order Success invoice/PDF; cart is cleared after leaving success page.
        onNavigate(Page.ORDER_SUCCESS, result.orderId);
      } else {
        setError(result.error || 'Dështoi krijimi i porosisë. Ju lutem provoni përsëri.');
      }
    } catch (err: any) {
      console.error('Error placing order:', err);
      setError('Ndodhi një gabim i papritur. Ju lutem provoni përsëri.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (orderItems.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center py-20 bg-slate-50">
        <div className="w-24 h-24 bg-slate-100 rounded-full flex items-center justify-center mb-6">
          <span className="material-symbols-outlined text-5xl text-slate-300">shopping_cart_off</span>
        </div>
        <h2 className="text-2xl font-bold text-slate-800">Shporta juaj është boshe</h2>
        <p className="text-slate-500 mt-2">Nuk keni asnjë produkt të zgjedhur për të vazhduar.</p>
        <button 
          onClick={() => onNavigate(Page.CATALOG)}
          className="mt-8 h-12 px-8 bg-primary text-white rounded-lg font-semibold shadow-lg shadow-primary/20 hover:bg-blue-600 transition-all focus:outline-none focus:ring-2 focus:ring-primary/30"
        >
          Shiko Katalogun
        </button>
      </div>
    );
  }

  return (
    <main className="flex-1 px-4 md:px-10 lg:px-20 py-8 bg-slate-50">
      <div className="max-w-[1280px] mx-auto">
        <nav className="flex mb-4 text-sm text-slate-500 gap-2 items-center">
          <button onClick={() => onNavigate(Page.CATALOG)} className="hover:text-primary font-semibold">Katalogu</button>
          <span className="material-symbols-outlined text-sm">chevron_right</span>
          <span className="font-semibold text-slate-900">Checkout</span>
        </nav>

        <h1 className="text-slate-900 text-4xl font-bold leading-tight tracking-[-0.033em] mb-8">Konfirmimi i Porosisë</h1>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 space-y-8">
            {/* Expanded Order Items Table */}
            <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden min-h-[400px]">
              <div className="px-6 py-4 border-b border-slate-100 bg-slate-50/50 flex justify-between items-center">
                <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">Detajet e Artikujve</h3>
                <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-widest">{orderItems.length} artikuj gjithsej</span>
              </div>
              <div className="overflow-x-auto no-scrollbar">
                <table className="w-full text-left border-collapse min-w-[600px]">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200">
                      <th className="px-6 py-4 text-[10px] font-semibold uppercase tracking-widest text-slate-500">Produkti</th>
                      <th className="px-6 py-4 text-[10px] font-semibold uppercase tracking-widest text-slate-500 text-center">Sasia</th>
                      <th className="px-6 py-4 text-[10px] font-semibold uppercase tracking-widest text-slate-500 text-right">Vlera</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                    {orderItems.map(item => (
                      <tr key={item.product.id} className="hover:bg-slate-50/50 transition-colors">
                        <td className="px-6 py-5">
                          <div className="flex items-center gap-4">
                            {item.product.image ? (
                              <img
                                src={item.product.image}
                                alt={item.product.name}
                                loading="lazy"
                                onError={(e) => {
                                  (e.currentTarget as HTMLImageElement).style.display = 'none';
                                  const fallback = e.currentTarget.nextElementSibling as HTMLElement | null;
                                  if (fallback) fallback.style.display = 'flex';
                                }}
                                className="size-14 rounded-lg object-cover shrink-0 border border-slate-100 shadow-inner bg-white"
                              />
                            ) : null}
                            <div
                              className="size-14 rounded-lg bg-slate-100 flex items-center justify-center shrink-0 text-slate-300 border border-slate-100 shadow-inner"
                              style={{ display: item.product.image ? 'none' : 'flex' }}
                            >
                              <span className="material-symbols-outlined text-3xl">image</span>
                            </div>
                            <div className="flex flex-col">
                              <span className="text-sm font-bold text-slate-900">{item.product.name}</span>
                              <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-tight">Barkodi: {item.product.barcode} | {item.product.brand}</span>
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-5">
                          <div className="flex items-center justify-center gap-3 bg-slate-50 p-1.5 rounded-lg border border-slate-200 w-fit mx-auto">
                            <button 
                              onClick={() => updateQuantity(item.product.id, -1)}
                              className="size-8 flex items-center justify-center rounded-lg bg-white border border-slate-200 text-slate-400 hover:text-red-500 hover:border-red-200 transition-all shadow-sm focus:outline-none focus:ring-2 focus:ring-red-400/30"
                            >
                              <span className="material-symbols-outlined text-sm">remove</span>
                            </button>
                            <span className="w-8 text-center text-sm font-bold text-slate-900">{item.quantity}</span>
                            <button 
                              onClick={() => updateQuantity(item.product.id, 1)}
                              className="size-8 flex items-center justify-center rounded-lg bg-white border border-slate-200 text-slate-400 hover:text-primary hover:border-primary transition-all shadow-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                            >
                              <span className="material-symbols-outlined text-sm">add</span>
                            </button>
                          </div>
                        </td>
                        <td className="px-6 py-5 text-right">
                          <div className="flex flex-col">
                            <span className="text-sm font-bold text-primary">{formatPrice(item.product.price * item.quantity)}</span>
                            <span className="text-[10px] text-slate-400 font-semibold">{formatPrice(item.product.price)} / njësi</span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="p-8 bg-slate-50/50 border-t border-slate-100">
                <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-4">Të Dhënat e Kontaktit për Transport</h4>
                
                {/* Phone Number Field */}
                <div className="mb-4">
                  <label className="block text-xs font-semibold text-slate-500 mb-2" htmlFor="phone">
                    Numri i Telefonit *
                  </label>
                  <input
                    id="phone"
                    type="tel"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="+355 69 123 4567"
                    className={`w-full px-4 py-3 rounded-lg border-2 text-sm font-medium transition-all focus:outline-none focus:ring-2 ${
                      customerPhone.length === 0 
                        ? 'border-slate-200 bg-white focus:border-primary focus:ring-primary/10'
                        : isPhoneValid 
                          ? 'border-emerald-300 bg-emerald-50/50 focus:border-emerald-500 focus:ring-emerald-500/10'
                          : 'border-red-300 bg-red-50/50 focus:border-red-500 focus:ring-red-500/10'
                    }`}
                    aria-describedby={customerPhone.length > 0 && !isPhoneValid ? "phone-error" : undefined}
                  />
                  {customerPhone.length > 0 && !isPhoneValid && (
                    <p id="phone-error" className="text-[10px] text-red-500 mt-1 font-medium">Numri i telefonit duhet të jetë të paktën 6 shifra</p>
                  )}
                </div>
                
                {/* Address Field */}
                <div className="mb-2">
                  <label className="block text-xs font-semibold text-slate-500 mb-2" htmlFor="address">
                    Adresa e Dërgesës *
                  </label>
                  <textarea
                    id="address"
                    value={customerAddress}
                    onChange={(e) => setCustomerAddress(e.target.value)}
                    placeholder="Rruga, Numri, Qyteti, Kodi Postar"
                    rows={2}
                    className={`w-full px-4 py-3 rounded-lg border-2 text-sm font-medium transition-all resize-none focus:outline-none focus:ring-2 ${
                      customerAddress.length === 0 
                        ? 'border-slate-200 bg-white focus:border-primary focus:ring-primary/10'
                        : isAddressValid 
                          ? 'border-emerald-300 bg-emerald-50/50 focus:border-emerald-500 focus:ring-emerald-500/10'
                          : 'border-red-300 bg-red-50/50 focus:border-red-500 focus:ring-red-500/10'
                    }`}
                    aria-describedby={customerAddress.length > 0 && !isAddressValid ? "address-error" : undefined}
                  />
                  {customerAddress.length > 0 && !isAddressValid && (
                    <p id="address-error" className="text-[10px] text-red-500 mt-1 font-medium">Adresa duhet të jetë të paktën 5 karaktere</p>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-1">
            <div className="bg-white rounded-lg border border-slate-200 shadow-xl p-8 sticky top-24">
              <h3 className="text-lg font-bold text-slate-900 mb-6 border-b border-slate-100 pb-4">Përmbledhja</h3>
              
              {/* Currency Selector */}
              <div className="mb-4 flex items-center gap-2">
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
              
              <div className="space-y-4">
                <div className="flex justify-between text-sm">
                  <span className="text-slate-500 font-medium">Nëntotali</span>
                  <span className="font-bold text-slate-900">{formatPrice(subtotal)}</span>
                </div>
                <hr className="border-slate-100 my-6"/>
                <div className="flex flex-col mb-8">
                  <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-widest mb-1">Shuma Totale</span>
                  <span className="text-5xl font-bold text-primary tracking-tighter">{formatPrice(grandTotal)}</span>
                </div>
                <div className="space-y-4 pt-4">
                  {error && (
                    <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm font-medium">
                      <div className="flex items-center gap-2">
                        <span className="material-symbols-outlined text-lg">error</span>
                        {error}
                      </div>
                    </div>
                  )}
                  <button 
                    onClick={handlePlaceOrder}
                    disabled={isSubmitting || !isFormValid}
                    className={`w-full flex items-center justify-center rounded-lg h-16 text-lg font-semibold shadow-xl shadow-primary/30 transition-all transform active:scale-[0.98] focus:outline-none focus:ring-2 focus:ring-primary/30 ${
                      isSubmitting || !isFormValid
                        ? 'bg-slate-300 cursor-not-allowed text-slate-500' 
                        : 'bg-primary hover:bg-blue-600 text-white'
                    }`}
                  >
                    {isSubmitting ? (
                      <>
                        <span className="material-symbols-outlined animate-spin mr-3 text-2xl">refresh</span>
                        Duke Procesuar...
                      </>
                    ) : (
                      <>
                        Dërgo Porosinë
                        <span className="material-symbols-outlined ml-3 text-2xl">send</span>
                      </>
                    )}
                  </button>
                  <div className="flex items-center justify-center gap-2 text-slate-500">
                    <span className="material-symbols-outlined text-sm">verified_user</span>
                    <span className="text-[11px] font-semibold">Transaksion i Sigurt B2B</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
};

export default Checkout;
