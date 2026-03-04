import React, { useEffect, useState } from 'react';
import { Page, User } from '../types';
import { auth as supabaseAuth, supabase } from '../lib/supabase';
import { sendNewAccountNotificationSafe } from '../lib/email-service';

interface AuthProps {
  type: Page;
  onNavigate: (page: Page) => void;
  onLogin: (user: User) => void;
}

function fallbackNameFromEmail(email: string): string {
  return email.split('@')[0] || 'Customer';
}

function toGoogleAuthErrorMessage(err: any, fallback: string): string {
  const message = String(err?.message || fallback);
  const lower = message.toLowerCase();

  if (lower.includes('provider') && lower.includes('not enabled')) {
    return 'Google login nuk eshte aktiv ne Supabase Auth. Aktivizoni provider-in Google.';
  }
  if (lower.includes('redirect') || lower.includes('callback')) {
    return 'Google redirect URL nuk eshte konfiguruar sakte ne Supabase Auth.';
  }

  return message;
}

function buildOAuthRedirectUrl(): string {
  const { origin, pathname } = window.location;
  return `${origin}${pathname}`;
}

function clearResetPasswordPath(): void {
  if (window.location.pathname.replace(/\/+$/, '').toLowerCase() !== '/reset-password') return;
  window.history.replaceState({}, '', `${window.location.origin}/`);
}

const ADMIN_CREDENTIALS = {
  email: 'admin@nuvetia.al',
  password: 'Admin123',
} as const;

const CUSTOMER_CREDENTIALS = {
  email: 'info@vetmonge.al',
  password: 'Admin123',
} as const;

export const Login: React.FC<AuthProps> = ({ onNavigate, onLogin }) => {
  const [activePortal, setActivePortal] = useState<'USER' | 'ADMIN'>('USER');
  const [email, setEmail] = useState(CUSTOMER_CREDENTIALS.email);
  const [password, setPassword] = useState(CUSTOMER_CREDENTIALS.password);
  const [rememberMe, setRememberMe] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      const emailTrimmed = email.trim();
      const normalizedEmail = emailTrimmed.toLowerCase();
      const isAdminSessionUser = async (authUser: any): Promise<boolean> => {
        const metadata = authUser?.user_metadata || {};
        const appMetadata = authUser?.app_metadata || {};
        const metadataRole = String(metadata.role || appMetadata.role || '').toLowerCase();
        const metadataIsAdmin = metadata.is_admin === true || appMetadata.is_admin === true;
        if (metadataRole === 'admin' || metadataIsAdmin) return true;

        if ((authUser?.email || '').toLowerCase() === ADMIN_CREDENTIALS.email) return true;

        try {
          const { data: profile } = await supabase
            .from('users')
            .select('role')
            .eq('id', authUser.id)
            .maybeSingle();
          return String((profile as any)?.role || '').toLowerCase() === 'admin';
        } catch (err) {
          console.warn('[Auth] Admin role lookup failed:', err);
          return false;
        }
      };

      if (activePortal === 'ADMIN') {
        if (normalizedEmail !== ADMIN_CREDENTIALS.email || password !== ADMIN_CREDENTIALS.password) {
          setError(`Per admin perdor: ${ADMIN_CREDENTIALS.email} / ${ADMIN_CREDENTIALS.password}`);
          return;
        }

        const { data: adminData, error: adminSignInError } = await supabaseAuth.signInWithPassword(
          ADMIN_CREDENTIALS.email,
          ADMIN_CREDENTIALS.password
        );
        if (adminSignInError || !adminData?.user) {
          setError(adminSignInError?.message || 'Admin login deshtoi ne Supabase.');
          return;
        }

        const hasAdminAccess = await isAdminSessionUser(adminData.user);
        if (!hasAdminAccess) {
          await supabaseAuth.signOut();
          setError('Kjo llogari nuk ka akses ne panelin e administratorit.');
          return;
        }

        const metadata = adminData.user.user_metadata || {};
        const fullName =
          (metadata.full_name as string) ||
          (metadata.name as string) ||
          'Administrator Nuvetia';

        onLogin({
          id: adminData.user.id,
          name: fullName,
          email: adminData.user.email || emailTrimmed,
          role: 'ADMIN',
          isProfileConfirmed: true,
        });
        return;
      }

      const { data, error: signInError } = await supabaseAuth.signInWithPassword(
        emailTrimmed,
        password
      );
      if (signInError || !data?.user) {
        setError(signInError?.message || 'Login deshtoi ne Supabase.');
        return;
      }

      const metadata = data.user.user_metadata || {};
      const fullName =
        (metadata.full_name as string) ||
        (metadata.name as string) ||
        fallbackNameFromEmail(emailTrimmed);

      onLogin({
        id: data.user.id,
        name: fullName,
        email: data.user.email || emailTrimmed,
        role: 'USER',
        isProfileConfirmed: true,
      });
    } catch (err: any) {
      setError(err?.message || 'Ndodhi nje gabim gjate kycjes.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setIsSubmitting(true);

    try {
      const { error: oauthError } = await supabaseAuth.signInWithOAuth('google', {
        redirectTo: buildOAuthRedirectUrl(),
        queryParams: {
          prompt: 'select_account',
        },
      });

      if (oauthError) {
        setError(toGoogleAuthErrorMessage(oauthError, 'Google login deshtoi.'));
      }
    } catch (err: any) {
      setError(toGoogleAuthErrorMessage(err, 'Ndodhi nje gabim gjate Google login.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen bg-slate-50">
      <div className={`hidden lg:flex lg:w-1/2 relative overflow-hidden flex-col justify-between p-20 text-white transition-colors duration-500 ${activePortal === 'ADMIN' ? 'bg-slate-900' : 'bg-primary'}`}>
        <div className="relative z-10">
          <div className="flex items-center gap-3 mb-12">
            <div className={`size-12 rounded-lg flex items-center justify-center shadow-xl transition-colors ${activePortal === 'ADMIN' ? 'bg-white text-slate-900' : 'bg-white text-primary'}`}>
              <span className="material-symbols-outlined !text-3xl">{activePortal === 'ADMIN' ? 'admin_panel_settings' : 'hub'}</span>
            </div>
            <h2 className="text-3xl font-bold tracking-tighter">B2B Nuvetia</h2>
          </div>

          <div className="space-y-6">
            <h1 className="text-6xl font-bold leading-none">
              {activePortal === 'ADMIN' ? <>Menaxhimi <br /> Qendror.</> : <>Lidhja juaj <br /> me furnizimin.</>}
            </h1>
            <p className="text-xl text-blue-100 max-w-lg leading-relaxed opacity-80">
              {activePortal === 'ADMIN'
                ? 'Paneli kryesor per monitorimin e inventarit dhe menaxhimin e platformes.'
                : 'Platforma B2B per menaxhimin e porosive dhe inventarit.'}
            </p>
          </div>
        </div>
      </div>

      <div className="w-full lg:w-1/2 flex items-center justify-center p-8 md:p-16">
        <div className="max-w-md w-full">
          <div className="mb-10 text-center lg:text-left">
            <h2 className="text-5xl font-bold text-slate-900 tracking-tight mb-2">Nuvetia</h2>
            <p className="text-slate-500">Zgjidhni portalin per t'u kycur.</p>
          </div>

          <div className="bg-slate-100 p-1.5 rounded-lg flex mb-8 border border-slate-200 shadow-inner">
            <button
              type="button"
              onClick={() => {
                setActivePortal('USER');
                setError(null);
                setEmail(CUSTOMER_CREDENTIALS.email);
                setPassword(CUSTOMER_CREDENTIALS.password);
              }}
              className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-lg text-xs font-semibold uppercase tracking-widest transition-all focus:outline-none focus:ring-2 focus:ring-primary/30 ${activePortal === 'USER' ? 'bg-white text-primary shadow-md' : 'text-slate-500 hover:text-slate-800'}`}
            >
              <span className="material-symbols-outlined text-lg">shopping_basket</span>
              Customer
            </button>
            <button
              type="button"
              onClick={() => {
                setActivePortal('ADMIN');
                setError(null);
                setEmail(ADMIN_CREDENTIALS.email);
                setPassword(ADMIN_CREDENTIALS.password);
              }}
              className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-lg text-xs font-semibold uppercase tracking-widest transition-all focus:outline-none focus:ring-2 focus:ring-slate-400/30 ${activePortal === 'ADMIN' ? 'bg-slate-900 text-white shadow-md' : 'text-slate-500 hover:text-slate-800'}`}
            >
              <span className="material-symbols-outlined text-lg">shield_person</span>
              Administrator
            </button>
          </div>

          <form className="space-y-6" onSubmit={handleSubmit}>
            {error && (
              <div className="p-4 bg-red-50 border border-red-100 text-red-600 text-sm font-semibold rounded-lg flex items-center gap-3">
                <span className="material-symbols-outlined">error</span>
                {error}
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-semibold uppercase tracking-widest text-slate-900" htmlFor="email-input">
                {activePortal === 'ADMIN' ? 'Admin Email' : 'Email'}
              </label>
              <div className="relative">
                <span className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-slate-400">
                  {activePortal === 'ADMIN' ? 'badge' : 'mail'}
                </span>
                <input
                  id="email-input"
                  className="w-full h-14 pl-12 pr-4 bg-white border border-slate-200 rounded-lg focus:ring-4 focus:ring-primary/10 focus:border-primary transition-all outline-none font-medium"
                  placeholder={activePortal === 'ADMIN' ? ADMIN_CREDENTIALS.email : CUSTOMER_CREDENTIALS.email}
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between items-center">
                <label className="text-xs font-semibold uppercase tracking-widest text-slate-900" htmlFor="password-input">Password</label>
                <button type="button" onClick={() => onNavigate(Page.FORGOT_PASSWORD)} className="text-xs font-semibold text-primary hover:underline">Harrova password</button>
              </div>
              <div className="relative">
                <span className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-slate-400">lock</span>
                <input
                  id="password-input"
                  className="w-full h-14 pl-12 pr-4 bg-white border border-slate-200 rounded-lg focus:ring-4 focus:ring-primary/10 focus:border-primary transition-all outline-none"
                  placeholder="********"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
            </div>

            <div className="flex items-center">
              <label className="flex items-center gap-3 cursor-pointer group">
                <div className={`size-5 rounded border flex items-center justify-center transition-all ${rememberMe ? (activePortal === 'ADMIN' ? 'bg-slate-900 border-slate-900' : 'bg-primary border-primary') : 'bg-white border-slate-200 group-hover:border-primary'}`}>
                  <input type="checkbox" className="hidden" checked={rememberMe} onChange={() => setRememberMe(!rememberMe)} />
                  {rememberMe && <span className="material-symbols-outlined text-white text-sm font-bold">check</span>}
                </div>
                <span className="text-sm font-medium text-slate-500">Me mbaj mend</span>
              </label>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className={`w-full h-14 text-white font-semibold rounded-lg shadow-xl transition-all disabled:opacity-70 focus:outline-none focus:ring-2 focus:ring-primary/30 ${activePortal === 'ADMIN' ? 'bg-slate-900 hover:bg-slate-800 shadow-slate-900/20' : 'bg-primary hover:bg-blue-600 shadow-primary/20'}`}
            >
              {isSubmitting ? 'Duke u kycur...' : activePortal === 'ADMIN' ? 'Kycu ne Panel' : 'Kycu si Partner'}
            </button>

            {activePortal === 'USER' && (
              <>
                <div className="relative py-1">
                  <div className="absolute inset-0 flex items-center">
                    <span className="w-full border-t border-slate-200" />
                  </div>
                  <div className="relative flex justify-center text-xs font-semibold uppercase tracking-widest text-slate-400">
                    <span className="bg-slate-50 px-3">ose</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={isSubmitting}
                  className="w-full h-14 bg-white border border-slate-200 text-slate-900 font-semibold rounded-lg shadow-sm hover:border-primary hover:text-primary transition-all disabled:opacity-70 flex items-center justify-center gap-3 focus:outline-none focus:ring-2 focus:ring-primary/30"
                >
                  <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
                    <path fill="#EA4335" d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.9-5.5 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.2.8 4 1.5l2.7-2.6C17 3.3 14.7 2.2 12 2.2 6.9 2.2 2.8 6.3 2.8 11.4S6.9 20.6 12 20.6c6.9 0 8.6-4.8 8.6-7.2 0-.5-.1-.9-.1-1.2H12z" />
                    <path fill="#34A853" d="M2.8 11.4c0 1.6.4 3.1 1.2 4.4l3.6-2.8c-.3-.6-.5-1.1-.5-1.6s.2-1 .5-1.6L4 6.9c-.8 1.3-1.2 2.8-1.2 4.5z" />
                    <path fill="#FBBC05" d="M12 20.6c2.7 0 5-.9 6.7-2.5l-3.2-2.6c-.9.6-2.1 1.1-3.5 1.1-2.6 0-4.9-1.8-5.7-4.2l-3.6 2.8c1.7 3.3 5.1 5.4 9.3 5.4z" />
                    <path fill="#4285F4" d="M18.7 18.1c1.8-1.7 2.9-4.1 2.9-6.7 0-.5-.1-.9-.1-1.2H12v3.9h5.5c-.2 1.1-.8 2.7-2.3 3.9l3.5 2.1z" />
                  </svg>
                  Vazhdo me Google
                </button>
              </>
            )}
          </form>

          {activePortal === 'USER' && (
            <div className="mt-10 pt-8 border-t border-slate-200 text-center">
              <p className="text-slate-500 text-sm">
                Nuk jeni ende partner?
                <button onClick={() => onNavigate(Page.REGISTER)} className="text-primary font-bold hover:underline ml-2">Apliko per llogari</button>
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export const Register: React.FC<AuthProps> = ({ onNavigate }) => {
  const [agreed, setAgreed] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [businessName, setBusinessName] = useState('');
  const [vatId, setVatId] = useState('');
  const [businessAddress, setBusinessAddress] = useState('');
  const [businessType, setBusinessType] = useState('Shitje me pakice (Retail)');
  const [website, setWebsite] = useState('');
  const [representativeName, setRepresentativeName] = useState('');
  const [representativeEmail, setRepresentativeEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');

  const handleGoogleRegister = async () => {
    setSubmitError(null);
    setIsSubmitting(true);

    try {
      const { error: oauthError } = await supabaseAuth.signInWithOAuth('google', {
        redirectTo: buildOAuthRedirectUrl(),
        queryParams: {
          prompt: 'select_account',
        },
      });

      if (oauthError) {
        setSubmitError(toGoogleAuthErrorMessage(oauthError, 'Regjistrimi me Google deshtoi.'));
      }
    } catch (err: any) {
      setSubmitError(toGoogleAuthErrorMessage(err, 'Ndodhi nje gabim gjate regjistrimit me Google.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (!agreed) {
      setSubmitError('Duhet te pranoni kushtet.');
      return;
    }

    if (password.length < 8) {
      setSubmitError('Password duhet te kete minimumi 8 karaktere.');
      return;
    }

    setIsSubmitting(true);
    try {
      const { data, error } = await supabaseAuth.signUp(representativeEmail.trim(), password, {
        full_name: representativeName,
        business_name: businessName,
        business_type: businessType,
        vat_id: vatId,
        address: businessAddress,
        website: website || null,
        phone: phone || null,
      });

      if (error) {
        setSubmitError(error.message);
        return;
      }

      sendNewAccountNotificationSafe({
        fullName: representativeName,
        email: representativeEmail.trim(),
        businessName,
        businessType,
        phone,
        createdAt: new Date(),
      });

      setIsSuccess(true);

      // If email confirmation is enabled in Supabase, user must verify first.
      if (!data.session) {
        console.log('[Auth] Signup completed; waiting for email confirmation.');
      }

      setTimeout(() => {
        onNavigate(Page.LOGIN);
      }, 3000);
    } catch (err: any) {
      setSubmitError(err?.message || 'Ndodhi nje gabim gjate regjistrimit.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isSuccess) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-3xl shadow-2xl p-12 text-center border border-slate-200">
          <div className="size-20 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-6">
            <span className="material-symbols-outlined text-4xl">task_alt</span>
          </div>
          <h2 className="text-3xl font-black text-slate-900 mb-4">Llogaria u krijua!</h2>
          <p className="text-slate-500 mb-8 leading-relaxed">
            Regjistrimi u krye me sukses. Nese kerkohet konfirmim email nga Supabase, kontrolloni inbox para kycjes.
          </p>
          <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
            <div className="h-full bg-emerald-500 animate-[progress_3s_linear]" />
          </div>
          <p className="text-[10px] font-black uppercase text-slate-400 mt-4 tracking-widest">Duke ju kthyer te kycja...</p>
        </div>
        <style>{`
          @keyframes progress {
            from { width: 0%; }
            to { width: 100%; }
          }
        `}</style>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center py-12 px-4">
      <div className="max-w-4xl w-full bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden">
        <div className="bg-primary p-12 text-white flex flex-col md:flex-row justify-between items-center gap-6">
          <div className="text-center md:text-left">
            <h1 className="text-3xl font-black mb-2">Regjistrim Partneri B2B</h1>
            <p className="text-blue-100 max-w-md">Plotesoni te dhenat per krijimin e llogarise.</p>
          </div>
          <div className="size-20 bg-white/10 rounded-2xl flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-4xl">business_center</span>
          </div>
        </div>

        <div className="p-8 md:p-12">
          <form className="space-y-12" onSubmit={handleRegisterSubmit}>
            {submitError && (
              <div className="p-4 bg-red-50 border border-red-100 text-red-600 text-sm font-bold rounded-xl">
                {submitError}
              </div>
            )}

            <section className="space-y-4">
              <button
                type="button"
                onClick={handleGoogleRegister}
                disabled={isSubmitting}
                className="w-full h-14 bg-white border border-slate-200 text-slate-900 font-black rounded-xl shadow-sm hover:border-primary hover:text-primary transition-all disabled:opacity-70 flex items-center justify-center gap-3"
              >
                <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#EA4335" d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.9-5.5 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.2.8 4 1.5l2.7-2.6C17 3.3 14.7 2.2 12 2.2 6.9 2.2 2.8 6.3 2.8 11.4S6.9 20.6 12 20.6c6.9 0 8.6-4.8 8.6-7.2 0-.5-.1-.9-.1-1.2H12z" />
                  <path fill="#34A853" d="M2.8 11.4c0 1.6.4 3.1 1.2 4.4l3.6-2.8c-.3-.6-.5-1.1-.5-1.6s.2-1 .5-1.6L4 6.9c-.8 1.3-1.2 2.8-1.2 4.5z" />
                  <path fill="#FBBC05" d="M12 20.6c2.7 0 5-.9 6.7-2.5l-3.2-2.6c-.9.6-2.1 1.1-3.5 1.1-2.6 0-4.9-1.8-5.7-4.2l-3.6 2.8c1.7 3.3 5.1 5.4 9.3 5.4z" />
                  <path fill="#4285F4" d="M18.7 18.1c1.8-1.7 2.9-4.1 2.9-6.7 0-.5-.1-.9-.1-1.2H12v3.9h5.5c-.2 1.1-.8 2.7-2.3 3.9l3.5 2.1z" />
                </svg>
                Regjistrohu Direkt me Google
              </button>
              <div className="relative">
                <div className="absolute inset-0 flex items-center">
                  <span className="w-full border-t border-slate-200" />
                </div>
                <div className="relative flex justify-center text-xs font-black uppercase tracking-widest text-slate-400">
                  <span className="bg-white px-3">ose ploteso formularin</span>
                </div>
              </div>
            </section>

            <section className="space-y-6">
              <div className="flex items-center gap-3 pb-2 border-b border-slate-100">
                <span className="material-symbols-outlined text-primary">domain</span>
                <h3 className="font-black text-slate-900 uppercase tracking-wider text-sm">1. Te dhenat e subjektit</h3>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-1.5">
                  <label className="text-xs font-black uppercase text-slate-500 tracking-widest">Emri i biznesit</label>
                  <input required value={businessName} onChange={(e) => setBusinessName(e.target.value)} className="w-full h-12 px-4 rounded-xl border border-slate-200 bg-slate-50 focus:ring-4 focus:ring-primary/10 focus:border-primary transition-all outline-none font-medium" placeholder="Nuvetia shpk" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-black uppercase text-slate-500 tracking-widest">NIPT / VAT ID</label>
                  <input required value={vatId} onChange={(e) => setVatId(e.target.value)} className="w-full h-12 px-4 rounded-xl border border-slate-200 bg-slate-50 focus:ring-4 focus:ring-primary/10 focus:border-primary transition-all outline-none font-medium" placeholder="L12345678Q" />
                </div>
                <div className="md:col-span-2 space-y-1.5">
                  <label className="text-xs font-black uppercase text-slate-500 tracking-widest">Adresa</label>
                  <input required value={businessAddress} onChange={(e) => setBusinessAddress(e.target.value)} className="w-full h-12 px-4 rounded-xl border border-slate-200 bg-slate-50 focus:ring-4 focus:ring-primary/10 focus:border-primary transition-all outline-none font-medium" placeholder="Rruga, Nr, Qyteti" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-black uppercase text-slate-500 tracking-widest">Lloji i biznesit</label>
                  <select value={businessType} onChange={(e) => setBusinessType(e.target.value)} className="w-full h-12 px-4 rounded-xl border border-slate-200 bg-slate-50 focus:ring-4 focus:ring-primary/10 focus:border-primary transition-all outline-none font-bold text-sm">
                    <option>Shitje me pakice (Retail)</option>
                    <option>Distributor / Shumice</option>
                    <option>Klinike Veterinare</option>
                    <option>Pet Shop</option>
                    <option>HORECA</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-black uppercase text-slate-500 tracking-widest">Website (opsionale)</label>
                  <input value={website} onChange={(e) => setWebsite(e.target.value)} className="w-full h-12 px-4 rounded-xl border border-slate-200 bg-slate-50 focus:ring-4 focus:ring-primary/10 focus:border-primary transition-all outline-none font-medium" placeholder="www.biznesi.al" />
                </div>
              </div>
            </section>

            <section className="space-y-6">
              <div className="flex items-center gap-3 pb-2 border-b border-slate-100">
                <span className="material-symbols-outlined text-primary">person_check</span>
                <h3 className="font-black text-slate-900 uppercase tracking-wider text-sm">2. Te dhenat e perfaqesuesit</h3>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-1.5">
                  <label className="text-xs font-black uppercase text-slate-500 tracking-widest">Emer mbiemer</label>
                  <input required value={representativeName} onChange={(e) => setRepresentativeName(e.target.value)} className="w-full h-12 px-4 rounded-xl border border-slate-200 bg-slate-50 focus:ring-4 focus:ring-primary/10 focus:border-primary transition-all outline-none font-medium" placeholder="Personi i kontaktit" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-black uppercase text-slate-500 tracking-widest">Email</label>
                  <input required type="email" value={representativeEmail} onChange={(e) => setRepresentativeEmail(e.target.value)} className="w-full h-12 px-4 rounded-xl border border-slate-200 bg-slate-50 focus:ring-4 focus:ring-primary/10 focus:border-primary transition-all outline-none font-medium" placeholder="email@biznesi.al" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-black uppercase text-slate-500 tracking-widest">Telefon</label>
                  <input required type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full h-12 px-4 rounded-xl border border-slate-200 bg-slate-50 focus:ring-4 focus:ring-primary/10 focus:border-primary transition-all outline-none font-medium" placeholder="+355..." />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-black uppercase text-slate-500 tracking-widest">Password</label>
                  <input required type="password" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} className="w-full h-12 px-4 rounded-xl border border-slate-200 bg-slate-50 focus:ring-4 focus:ring-primary/10 focus:border-primary transition-all outline-none font-medium" placeholder="Minimumi 8 karaktere" />
                </div>
              </div>
            </section>

            <div className="bg-slate-50 p-6 rounded-2xl space-y-4 border border-slate-100">
              <label className="flex items-start gap-4 cursor-pointer group">
                <div className={`mt-0.5 size-6 rounded border flex items-center justify-center transition-all shrink-0 ${agreed ? 'bg-primary border-primary' : 'bg-white border-slate-200 group-hover:border-primary'}`}>
                  <input type="checkbox" className="hidden" checked={agreed} onChange={() => setAgreed(!agreed)} />
                  {agreed && <span className="material-symbols-outlined text-white text-sm font-bold">check</span>}
                </div>
                <span className="text-sm text-slate-500 leading-relaxed select-none">
                  Pajtohem me kushtet e sherbimit dhe politiken e privatesise.
                </span>
              </label>
            </div>

            <div className="flex flex-col md:flex-row gap-4 pt-4">
              <button
                type="submit"
                disabled={!agreed || isSubmitting}
                className="flex-1 h-14 bg-primary text-white font-black rounded-xl shadow-xl shadow-primary/20 hover:bg-blue-600 disabled:bg-slate-300 disabled:shadow-none transition-all flex items-center justify-center gap-2"
              >
                {isSubmitting ? 'Duke krijuar llogarine...' : 'Krijo Llogarine'}
                <span className="material-symbols-outlined">how_to_reg</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate(Page.LOGIN)}
                className="px-8 h-14 bg-white border border-slate-200 text-slate-900 font-bold rounded-xl hover:bg-slate-50 transition-all flex items-center justify-center gap-2"
              >
                <span className="material-symbols-outlined text-lg">arrow_back</span>
                Kthehu te Kycja
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

export const ForgotPassword: React.FC<AuthProps> = ({ onNavigate }) => {
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setIsSubmitting(true);

    try {
      const { error: resetError } = await supabaseAuth.resetPassword(email.trim());
      if (resetError) {
        setError(resetError.message);
      } else {
        setSuccess('Linku i resetimit u dergua ne email.');
      }
    } catch (err: any) {
      setError(err?.message || 'Ndodhi nje gabim gjate resetimit.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white shadow-2xl rounded-3xl border border-slate-200 p-10 text-center">
        <div className="size-20 bg-primary/10 text-primary rounded-full flex items-center justify-center mx-auto mb-6">
          <span className="material-symbols-outlined !text-4xl">lock_reset</span>
        </div>
        <h1 className="text-3xl font-black text-slate-900 tracking-tight">Harrove password?</h1>
        <p className="text-slate-500 mt-3 mb-8">Shkruani email-in per te derguar link resetimi.</p>

        <form className="space-y-6" onSubmit={handleSubmit}>
          {error && <p className="text-sm text-red-600 font-semibold">{error}</p>}
          {success && <p className="text-sm text-emerald-600 font-semibold">{success}</p>}
          <div className="relative">
            <span className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-slate-400">mail</span>
            <input
              className="w-full h-14 pl-12 pr-4 bg-slate-50 border border-[#cfdbe7] rounded-xl focus:ring-4 focus:ring-primary/10 focus:border-primary outline-none"
              placeholder="email@kompania.al"
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <button className="w-full h-14 bg-primary text-white font-black rounded-xl shadow-xl shadow-primary/20 hover:bg-blue-600 transition-all disabled:opacity-70" type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Duke derguar...' : 'Dergo Linkun'}
          </button>
        </form>

        <button onClick={() => onNavigate(Page.LOGIN)} className="mt-8 flex items-center gap-2 text-primary font-bold text-sm mx-auto hover:underline group">
          <span className="material-symbols-outlined text-lg group-hover:-translate-x-1 transition-transform">arrow_back</span>
          Kthehu te kycja
        </button>
      </div>
    </div>
  );
};

export const ResetPassword: React.FC<AuthProps> = ({ onNavigate }) => {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isCheckingSession, setIsCheckingSession] = useState(true);
  const [hasRecoverySession, setHasRecoverySession] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const isPasswordValid = password.length >= 8;
  const passwordsMatch = password === confirmPassword;

  useEffect(() => {
    let mounted = true;

    const checkRecoverySession = async () => {
      try {
        const { data, error: sessionError } = await supabaseAuth.getSession();
        if (!mounted) return;

        if (sessionError) {
          setError(sessionError.message);
          setHasRecoverySession(false);
          return;
        }

        const hasSession = Boolean(data.session);
        setHasRecoverySession(hasSession);

        if (!hasSession) {
          setError('Linku i resetimit eshte i pavlefshem ose ka skaduar. Kerkoni nje link te ri.');
        }
      } catch (err: any) {
        if (!mounted) return;
        setError(err?.message || 'Ndodhi nje gabim gjate verifikimit te linkut.');
        setHasRecoverySession(false);
      } finally {
        if (mounted) setIsCheckingSession(false);
      }
    };

    void checkRecoverySession();

    const { data: authListener } = supabaseAuth.onAuthStateChange((event, session) => {
      if (!mounted) return;
      if (event === 'PASSWORD_RECOVERY' || Boolean(session)) {
        setHasRecoverySession(true);
        setError(null);
      }
    });

    return () => {
      mounted = false;
      authListener.subscription.unsubscribe();
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!isPasswordValid) {
      setError('Password duhet te kete minimumi 8 karaktere.');
      return;
    }
    if (!passwordsMatch) {
      setError('Password-et nuk perputhen.');
      return;
    }
    if (!hasRecoverySession) {
      setError('Sessioni i resetimit nuk u gjet. Kerkoni nje link te ri resetimi.');
      return;
    }

    setIsSubmitting(true);
    try {
      const { error: updateError } = await supabaseAuth.updateUser({ password });
      if (updateError) {
        setError(updateError.message);
        return;
      }

      setSuccess('Password u perditesua me sukses. Tani mund te kyceni.');
      await supabaseAuth.signOut();
      clearResetPasswordPath();
      setTimeout(() => onNavigate(Page.LOGIN), 1200);
    } catch (err: any) {
      setError(err?.message || 'Ndodhi nje gabim gjate ndryshimit te password-it.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white shadow-2xl rounded-3xl border border-slate-200 p-10 text-center">
        <div className="size-20 bg-primary/10 text-primary rounded-full flex items-center justify-center mx-auto mb-6">
          <span className="material-symbols-outlined !text-4xl">lock</span>
        </div>
        <h1 className="text-3xl font-black text-slate-900 tracking-tight">Vendos Password te Ri</h1>
        <p className="text-slate-500 mt-3 mb-8">Shkruani password-in e ri per llogarine tuaj.</p>

        {isCheckingSession ? (
          <div className="py-8 text-sm text-slate-500 font-medium">Duke verifikuar linkun...</div>
        ) : (
          <form className="space-y-6" onSubmit={handleSubmit}>
            {error && <p className="text-sm text-red-600 font-semibold">{error}</p>}
            {success && <p className="text-sm text-emerald-600 font-semibold">{success}</p>}

            <div className="relative">
              <span className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-slate-400">lock</span>
              <input
                className="w-full h-14 pl-12 pr-4 bg-slate-50 border border-[#cfdbe7] rounded-xl focus:ring-4 focus:ring-primary/10 focus:border-primary outline-none"
                placeholder="Password i ri (min. 8)"
                required
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={8}
                disabled={!hasRecoverySession || isSubmitting}
              />
            </div>

            <div className="relative">
              <span className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-slate-400">lock_reset</span>
              <input
                className="w-full h-14 pl-12 pr-4 bg-slate-50 border border-[#cfdbe7] rounded-xl focus:ring-4 focus:ring-primary/10 focus:border-primary outline-none"
                placeholder="Konfirmo password"
                required
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                minLength={8}
                disabled={!hasRecoverySession || isSubmitting}
              />
            </div>

            <button
              className="w-full h-14 bg-primary text-white font-black rounded-xl shadow-xl shadow-primary/20 hover:bg-blue-600 transition-all disabled:opacity-70"
              type="submit"
              disabled={isSubmitting || !hasRecoverySession || !isPasswordValid || !passwordsMatch}
            >
              {isSubmitting ? 'Duke ruajtur...' : 'Perditeso Password'}
            </button>
          </form>
        )}

        <button
          onClick={() => {
            clearResetPasswordPath();
            onNavigate(Page.LOGIN);
          }}
          className="mt-8 flex items-center gap-2 text-primary font-bold text-sm mx-auto hover:underline group"
        >
          <span className="material-symbols-outlined text-lg group-hover:-translate-x-1 transition-transform">arrow_back</span>
          Kthehu te kycja
        </button>
      </div>
    </div>
  );
};
