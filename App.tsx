
import React, { useState, useEffect } from 'react';
import { Page, User, OrderItem } from './types';
import Header from './components/Header';
import Catalog from './pages/Catalog';
import Checkout from './pages/Checkout';
import AdminInventory from './pages/AdminInventory';
import AdminDashboard from './pages/AdminDashboard';
import AdminProductsByMonth from './pages/AdminProductsByMonth';
import OrderSuccess from './pages/OrderSuccess';
import MyOrders from './pages/MyOrders';
import Profile from './pages/Profile';
import Notifications from './pages/Notifications';
import AdminMerchants from './pages/AdminMerchants';
import TermsOfService from './pages/TermsOfService';
import PrivacyPolicy from './pages/PrivacyPolicy';
import { Login, Register, ForgotPassword, ResetPassword } from './pages/Auth';
import { supabase } from './lib/supabase';
import { createUserNotificationSafe, notifyAdminsSafe } from './lib/notifications';

const ADMIN_EMAIL = 'admin@nuvetia.al';
const RESET_PASSWORD_PATH = '/reset-password';

const resolveInitialPage = (): Page => {
  const path = window.location.pathname.replace(/\/+$/, '').toLowerCase();
  if (path === RESET_PASSWORD_PATH) {
    return Page.RESET_PASSWORD;
  }
  return Page.LOGIN;
};

const App: React.FC = () => {
  const [currentPage, setCurrentPage] = useState<Page>(resolveInitialPage);
  const [user, setUser] = useState<User | undefined>(undefined);
  const [orderItems, setOrderItems] = useState<OrderItem[]>([]);
  const [currentOrderId, setCurrentOrderId] = useState<string | undefined>(undefined);

  const mapAuthUserToAppUser = async (authUser: any): Promise<User> => {
    const email = authUser?.email || '';
    const metadata = authUser?.user_metadata || {};
    const appMetadata = authUser?.app_metadata || {};
    const metadataRole = String(metadata.role || appMetadata.role || '').toLowerCase();
    const metadataIsAdmin = metadata.is_admin === true || appMetadata.is_admin === true;

    let role: User['role'] = 'USER';
    if (metadataRole === 'admin' || metadataIsAdmin || email.toLowerCase() === ADMIN_EMAIL) {
      role = 'ADMIN';
    }

    let profileName = '';
    if (authUser?.id) {
      try {
        const { data: profile } = await supabase
          .from('users')
          .select('first_name,last_name,role')
          .eq('id', authUser.id)
          .maybeSingle();

        if (profile) {
          const firstName = String((profile as any).first_name || '').trim();
          const lastName = String((profile as any).last_name || '').trim();
          profileName = `${firstName} ${lastName}`.trim();
          if (String((profile as any).role || '').toLowerCase() === 'admin') {
            role = 'ADMIN';
          }
        }
      } catch (err) {
        console.warn('[Auth] Could not resolve profile role from users table:', err);
      }
    }

    const resolvedName =
      metadata.full_name ||
      metadata.name ||
      profileName ||
      (email.split('@')[0] || 'Customer');

    return {
      id: authUser?.id,
      name: resolvedName,
      role,
      email,
      isProfileConfirmed: true,
    };
  };

  useEffect(() => {
    let isMounted = true;

    const applySessionUser = async (sessionUser: any | null) => {
      if (!isMounted) return;

      if (!sessionUser) {
        // Keep hardcoded admin login behavior untouched if there is no Supabase session.
        setUser((prev) => (prev?.role === 'ADMIN' ? prev : undefined));
        return;
      }

      const mappedUser = await mapAuthUserToAppUser(sessionUser);
      if (!isMounted) return;

      setUser(mappedUser);
      setCurrentPage((prev) =>
        [Page.LOGIN, Page.REGISTER, Page.FORGOT_PASSWORD].includes(prev)
          ? mappedUser.role === 'ADMIN'
            ? Page.ADMIN_DASHBOARD
            : Page.CATALOG
          : prev
      );
    };

    const loadSession = async () => {
      const { data, error } = await supabase.auth.getSession();
      if (error) {
        console.error('[Auth] Failed to load session:', error);
        return;
      }
      await applySessionUser(data.session?.user || null);
    };

    if (window.location.pathname.replace(/\/+$/, '').toLowerCase() === RESET_PASSWORD_PATH) {
      setCurrentPage(Page.RESET_PASSWORD);
    }

    loadSession();

    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      void applySessionUser(session?.user || null);
    });

    return () => {
      isMounted = false;
      authListener.subscription.unsubscribe();
    };
  }, []);

  const handleLogin = (userData: User) => {
    setUser(userData);
    // Automatically navigate based on role
    setCurrentPage(userData.role === 'ADMIN' ? Page.ADMIN_DASHBOARD : Page.CATALOG);
  };

  const handleLogout = () => {
    supabase.auth.signOut().catch((err) => {
      console.warn('[Auth] Supabase signout warning:', err?.message || err);
    });
    setUser(undefined);
    setOrderItems([]);
    setCurrentPage(Page.LOGIN);
    setCurrentOrderId(undefined);
  };

  const handleConfirmProfile = () => {
    if (user) {
      setUser({ ...user, isProfileConfirmed: true });
      if (user.id) {
        void createUserNotificationSafe({
          userId: user.id,
          type: 'system',
          title: 'Profili u konfirmua',
          message: 'Te dhenat e profilit tuaj u konfirmuan me sukses.',
          data: { action: 'profile_confirmed' },
        });
      }

      void notifyAdminsSafe({
        type: 'system',
        title: 'Profil i konfirmuar nga klienti',
        message: `${user.name || user.email} konfirmoi profilin.`,
        data: { action: 'profile_confirmed', user_id: user.id || null, email: user.email },
      });
    }
  };

  const handleProfileUserUpdate = (patch: Partial<User>) => {
    setUser((prev) => (prev ? { ...prev, ...patch } : prev));
  };

  const handleNavigateWithOrderId = (page: Page, orderId?: string) => {
    setCurrentPage(page);
    if (orderId) {
      setCurrentOrderId(orderId);
    }
  };

  const handleUpdateQuantity = (productId: string, quantity: number) => {
    // Validate: only positive integers allowed (or 0 to remove)
    if (quantity < 0) return; // Don't allow negative
    
    const validatedQty = Math.round(Math.abs(quantity));
    
    setOrderItems((prev) => {
      const existing = prev.find((item) => item.product.id === productId);
      
      // If quantity is 0, remove the item
      if (validatedQty === 0) {
        return prev.filter((item) => item.product.id !== productId);
      }
      
      if (!existing) {
        // Can't add item without the product object - this is just for safety
        return prev;
      }
      
      return prev.map((item) => (item.product.id === productId ? { ...item, quantity: validatedQty } : item));
    });
  };

  const renderPage = () => {
    // Basic Auth Check
    const isAuth = [Page.LOGIN, Page.REGISTER, Page.FORGOT_PASSWORD, Page.RESET_PASSWORD].includes(currentPage);
    // Public info pages check
    const isPublicInfo = [Page.TERMS, Page.PRIVACY].includes(currentPage);
    
    if (!isAuth && !isPublicInfo && !user) return <Login type={Page.LOGIN} onNavigate={setCurrentPage} onLogin={handleLogin} />;

    switch (currentPage) {
      case Page.LOGIN:
        return <Login type={Page.LOGIN} onNavigate={setCurrentPage} onLogin={handleLogin} />;
      case Page.REGISTER:
        return <Register type={Page.REGISTER} onNavigate={setCurrentPage} onLogin={handleLogin} />;
      case Page.FORGOT_PASSWORD:
        return <ForgotPassword type={Page.FORGOT_PASSWORD} onNavigate={setCurrentPage} onLogin={handleLogin} />;
      case Page.RESET_PASSWORD:
        return <ResetPassword type={Page.RESET_PASSWORD} onNavigate={setCurrentPage} onLogin={handleLogin} />;
      
      // MERCHANT PAGES
      case Page.CATALOG:
        return <Catalog orderItems={orderItems} setOrderItems={setOrderItems} onNavigate={setCurrentPage} updateQuantity={handleUpdateQuantity} />;
      case Page.CHECKOUT:
        // Mandatory Profile Confirmation Check
        if (user?.role === 'USER' && !user.isProfileConfirmed) {
          return (
            <div className="flex-1 flex flex-col items-center justify-center py-20 bg-slate-50 px-6 text-center">
              <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-8 max-w-md">
                <div className="size-16 rounded-full bg-amber-100 text-amber-600 flex items-center justify-center mb-6 mx-auto">
                  <span className="material-symbols-outlined text-3xl">person_alert</span>
                </div>
                <h2 className="text-2xl font-bold text-slate-900 mb-3">Veprim i Nevojshëm</h2>
                <p className="text-slate-600 mb-8">Për arsye sigurie dhe faturimi, duhet të konfirmoni të dhënat e profilit tuaj para se të kryeni porosinë e parë.</p>
                <button 
                  onClick={() => setCurrentPage(Page.PROFILE)} 
                  className="bg-primary-500 text-white h-12 px-8 rounded-lg font-semibold shadow-sm hover:bg-primary-600 transition-all flex items-center gap-2 mx-auto"
                >
                  Konfirmo Profilin Tani
                  <span className="material-symbols-outlined">arrow_forward</span>
                </button>
              </div>
            </div>
          );
        }
        return <Checkout orderItems={orderItems} setOrderItems={setOrderItems} onNavigate={handleNavigateWithOrderId} user={user} />;
      case Page.ORDER_SUCCESS:
        return <OrderSuccess onNavigate={setCurrentPage} setOrderItems={setOrderItems} orderItems={orderItems} orderId={currentOrderId} />;
      case Page.MY_ORDERS:
        return <MyOrders onNavigate={setCurrentPage} />;
      case Page.PROFILE:
        return <Profile user={user} onNavigate={setCurrentPage} onConfirmProfile={handleConfirmProfile} onUserUpdate={handleProfileUserUpdate} />;
      case Page.NOTIFICATIONS:
        return <Notifications onNavigate={setCurrentPage} user={user} />;
      
      // INFO PAGES
      case Page.TERMS:
        return <TermsOfService onNavigate={setCurrentPage} />;
      case Page.PRIVACY:
        return <PrivacyPolicy onNavigate={setCurrentPage} />;
      
      // SHARED/ADMIN PAGES
      case Page.ADMIN_DASHBOARD:
         if (user?.role !== 'ADMIN') {
          return <Catalog orderItems={orderItems} setOrderItems={setOrderItems} onNavigate={setCurrentPage} updateQuantity={handleUpdateQuantity} />;
        }
        return <AdminDashboard onNavigate={setCurrentPage} />;
      case Page.ADMIN_INVENTORY:
        if (user?.role !== 'ADMIN') {
          return (
            <div className="flex-1 flex flex-col items-center justify-center py-20 bg-slate-50 px-6">
              <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-8 text-center max-w-md">
                <span className="material-symbols-outlined text-6xl text-red-500 mb-4 block">lock</span>
                <h2 className="text-2xl font-bold text-slate-900 mb-2">Qasje e Ndaluar</h2>
                <p className="text-slate-600 mb-6">Vetëm administratorët mund të shohin detajet e inventarit.</p>
                <button onClick={() => setCurrentPage(Page.CATALOG)} className="bg-primary-500 text-white px-6 py-2 rounded-lg font-semibold hover:bg-primary-600 transition-colors">Kthehu te Katalogu</button>
              </div>
            </div>
          );
        }
        return <AdminInventory />;

      case Page.ADMIN_PRODUCTS_BY_MONTH:
        if (user?.role !== 'ADMIN') {
          return (
            <div className="flex-1 flex flex-col items-center justify-center py-20 bg-slate-50 px-6">
              <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-8 text-center max-w-md">
                <span className="material-symbols-outlined text-6xl text-red-500 mb-4 block">lock</span>
                <h2 className="text-2xl font-bold text-slate-900 mb-2">Qasje e Ndaluar</h2>
                <p className="text-slate-600 mb-6">Vetem administratoret mund te shohin kete faqe.</p>
                <button onClick={() => setCurrentPage(Page.CATALOG)} className="bg-primary-500 text-white px-6 py-2 rounded-lg font-semibold hover:bg-primary-600 transition-colors">Kthehu te Katalogu</button>
              </div>
            </div>
          );
        }
        return <AdminProductsByMonth />;
      
      case Page.ADMIN_MERCHANTS:
        if (user?.role !== 'ADMIN') {
          return (
            <div className="flex-1 flex flex-col items-center justify-center py-20 bg-slate-50 px-6">
              <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-8 text-center max-w-md">
                <span className="material-symbols-outlined text-6xl text-red-500 mb-4 block">lock</span>
                <h2 className="text-2xl font-bold text-slate-900 mb-2">Qasje e Ndaluar</h2>
                <p className="text-slate-600 mb-6">Kjo faqe është e rezervuar vetëm për administratorët.</p>
                <button onClick={() => setCurrentPage(Page.CATALOG)} className="bg-primary-500 text-white px-6 py-2 rounded-lg font-semibold hover:bg-primary-600 transition-colors">Kthehu te Katalogu</button>
              </div>
            </div>
          );
        }
        return <AdminMerchants />;
      
      default:
        return <Login type={Page.LOGIN} onNavigate={setCurrentPage} onLogin={handleLogin} />;
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans">
      <Header 
        currentPage={currentPage} 
        user={user} 
        onNavigate={setCurrentPage} 
        onLogout={handleLogout} 
      />
      <div className="flex-1 flex flex-col" id="main-content">
        {renderPage()}
      </div>
      <footer className="py-8 px-4 md:px-6 lg:px-8 text-center bg-white border-t border-slate-200">
        <div className="max-w-[1200px] mx-auto">
          <p className="font-bold text-sm text-slate-900 mb-2">B2B Nuvetia Platform</p>
          <p className="text-xs text-slate-500">© 2026. Portali i Sigurt i Tregtisë me Shumicë. Sistemi i Menaxhimit Enterprise Enterprise 4.0.</p>
          <div className="flex justify-center gap-8 mt-6">
            <button onClick={() => setCurrentPage(Page.TERMS)} className="text-[10px] font-semibold uppercase tracking-widest hover:text-primary-600 transition-colors cursor-pointer">Kushtet</button>
            <button onClick={() => setCurrentPage(Page.PRIVACY)} className="text-[10px] font-semibold uppercase tracking-widest hover:text-primary-600 transition-colors cursor-pointer">Privatësia</button>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default App;
