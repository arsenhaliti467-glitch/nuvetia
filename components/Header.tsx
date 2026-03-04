
import React, { useState } from 'react';
import { Page, User } from '../types';

interface HeaderProps {
  currentPage: Page;
  user?: User;
  onNavigate: (page: Page) => void;
  onLogout: () => void;
}

const Header: React.FC<HeaderProps> = ({ currentPage, user, onNavigate, onLogout }) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  
  if ([Page.LOGIN, Page.REGISTER, Page.FORGOT_PASSWORD, Page.RESET_PASSWORD].includes(currentPage)) return null;

  const isAdmin = user?.role === 'ADMIN';

  const adminNavItems = [
    { id: Page.ADMIN_DASHBOARD, label: 'Paneli', icon: 'dashboard' },
    { id: Page.ADMIN_INVENTORY, label: 'Inventari', icon: 'inventory' },
    { id: Page.ADMIN_MERCHANTS, label: 'Porosite', icon: 'receipt_long' },
    { id: Page.ADMIN_PRODUCTS_BY_MONTH, label: 'Produktet 12M', icon: 'calendar_month' }
  ];

  const userNavItems = [
    { id: Page.CATALOG, label: 'Katalogu', icon: 'shopping_bag' },
    { id: Page.MY_ORDERS, label: 'Porositë', icon: 'history' }
  ];

  const navItems = isAdmin ? adminNavItems : userNavItems;

  return (
    <header className="sticky top-0 z-[100] bg-white border-b border-slate-200 text-slate-900 backdrop-blur-xl px-4 md:px-6 lg:px-12 py-4">
      <div className="max-w-[1400px] mx-auto flex items-center justify-between">
        {/* Logo Section */}
        <div className="flex items-center gap-4 lg:gap-12">
          <div 
            className="flex items-center gap-3 cursor-pointer group"
            onClick={() => onNavigate(isAdmin ? Page.ADMIN_DASHBOARD : Page.CATALOG)}
          >
            <div className="size-10 rounded-lg flex items-center justify-center shadow-sm bg-primary-500 text-white group-hover:scale-105 transition-transform">
              <span className="material-symbols-outlined !text-2xl font-bold">hub</span>
            </div>
            <div className="flex flex-col">
              <h2 className="text-lg font-bold leading-none tracking-tight">B2B Nuvetia</h2>
              <span className="text-[9px] font-semibold uppercase tracking-[0.2em] text-slate-500">Enterprise Portal</span>
            </div>
          </div>
          
          {/* Desktop Navigation */}
          <nav className="hidden lg:flex items-center gap-1">
            {navItems.map(link => (
              <button 
                key={link.id}
                onClick={() => onNavigate(link.id)}
                className={`px-4 py-2.5 rounded-lg flex items-center gap-2 text-sm font-semibold transition-all ${currentPage === link.id ? 'bg-primary-500 text-white shadow-sm' : 'text-slate-600 hover:text-primary-600 hover:bg-slate-100'}`}
              >
                <span className="material-symbols-outlined text-lg">{link.icon}</span>
                {link.label}
              </button>
            ))}
          </nav>
        </div>

        {/* Right Section - Desktop */}
        <div className="hidden lg:flex items-center gap-6">
          <button 
            onClick={() => onNavigate(Page.NOTIFICATIONS)}
            className="size-10 rounded-lg flex items-center justify-center transition-all relative bg-slate-100 text-slate-500 hover:bg-primary-50 hover:text-primary-600"
          >
            <span className="material-symbols-outlined">notifications</span>
            <span className="absolute top-2 right-2 size-2 bg-red-500 rounded-full border-2 border-white"></span>
          </button>

          <div 
            onClick={() => onNavigate(Page.PROFILE)}
            className="flex items-center gap-3 cursor-pointer group"
          >
             <div className="text-right">
                <p className="text-sm font-semibold text-slate-900 group-hover:text-primary-600 transition-colors">{user?.name}</p>
                <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wider">{isAdmin ? 'Master Administrator' : 'Merchant Partner'}</p>
             </div>
             <div className="size-11 rounded-lg border-2 shadow-sm bg-slate-100 text-slate-500 flex items-center justify-center group-hover:border-primary-300 group-hover:text-primary-600 transition-all">
               <span className="material-symbols-outlined">person</span>
             </div>
          </div>

          <button 
            onClick={onLogout}
            className="size-11 rounded-lg bg-red-50 text-red-500 hover:bg-red-500 hover:text-white transition-all flex items-center justify-center"
            title="Logout"
          >
             <span className="material-symbols-outlined">power_settings_new</span>
          </button>
        </div>

        {/* Mobile Menu Button */}
        <button 
          className="lg:hidden size-11 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center hover:bg-slate-200 transition-colors"
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
        >
          <span className="material-symbols-outlined">{mobileMenuOpen ? 'close' : 'menu'}</span>
        </button>
      </div>

      {/* Mobile Navigation Menu */}
      {mobileMenuOpen && (
        <div className="lg:hidden absolute top-full left-0 right-0 bg-white border-b border-slate-200 shadow-lg">
          <nav className="flex flex-col p-4 gap-2">
            {navItems.map(link => (
              <button 
                key={link.id}
                onClick={() => {
                  onNavigate(link.id);
                  setMobileMenuOpen(false);
                }}
                className={`px-4 py-3 rounded-lg flex items-center gap-3 text-base font-semibold transition-all ${currentPage === link.id ? 'bg-primary-500 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
              >
                <span className="material-symbols-outlined text-xl">{link.icon}</span>
                {link.label}
              </button>
            ))}
            
            <hr className="my-2 border-slate-200" />
            
            <button 
              onClick={() => {
                onNavigate(Page.NOTIFICATIONS);
                setMobileMenuOpen(false);
              }}
              className="px-4 py-3 rounded-lg flex items-center gap-3 text-base font-semibold text-slate-600 hover:bg-slate-100 transition-all"
            >
              <span className="material-symbols-outlined text-xl">notifications</span>
              Njoftimet
            </button>
            
            <button 
              onClick={() => {
                onNavigate(Page.PROFILE);
                setMobileMenuOpen(false);
              }}
              className="px-4 py-3 rounded-lg flex items-center gap-3 text-base font-semibold text-slate-600 hover:bg-slate-100 transition-all"
            >
              <span className="material-symbols-outlined text-xl">person</span>
              Profili
            </button>
            
            <button 
              onClick={() => {
                onLogout();
                setMobileMenuOpen(false);
              }}
              className="px-4 py-3 rounded-lg flex items-center gap-3 text-base font-semibold text-red-500 hover:bg-red-50 transition-all"
            >
              <span className="material-symbols-outlined text-xl">power_settings_new</span>
              Dil
            </button>
          </nav>
        </div>
      )}
    </header>
  );
};

export default Header;
