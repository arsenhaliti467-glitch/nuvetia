import React, { useEffect, useMemo, useState } from 'react';
import { User, Page } from '../types';
import { supabase } from '../lib/supabase';

interface ProfileProps {
  user?: User;
  onNavigate: (page: Page) => void;
  onConfirmProfile: () => void;
  onUserUpdate?: (patch: Partial<User>) => void;
}

type ProfileFormState = {
  fullName: string;
  businessEmail: string;
  phone: string;
  preferredLanguage: string;
  businessName: string;
  businessType: string;
  vatId: string;
  businessAddress: string;
};

const DEFAULT_FORM: ProfileFormState = {
  fullName: '',
  businessEmail: '',
  phone: '',
  preferredLanguage: 'Shqip',
  businessName: '',
  businessType: '',
  vatId: '',
  businessAddress: '',
};

const toSnapshot = (form: ProfileFormState): string =>
  JSON.stringify({
    fullName: form.fullName.trim(),
    businessEmail: form.businessEmail.trim().toLowerCase(),
    phone: form.phone.trim(),
    preferredLanguage: form.preferredLanguage.trim(),
    businessName: form.businessName.trim(),
    businessType: form.businessType.trim(),
    vatId: form.vatId.trim(),
    businessAddress: form.businessAddress.trim(),
  });

const splitFullName = (fullName: string): { firstName: string; lastName: string } => {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: '', lastName: '' };
  if (parts.length === 1) return { firstName: parts[0], lastName: '' };
  return { firstName: parts[0], lastName: parts.slice(1).join(' ') };
};

const Profile: React.FC<ProfileProps> = ({ user, onNavigate, onConfirmProfile, onUserUpdate }) => {
  const [isConfirmed, setIsConfirmed] = useState(user?.isProfileConfirmed || false);
  const [isLoadingProfile, setIsLoadingProfile] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);
  const [form, setForm] = useState<ProfileFormState>({
    ...DEFAULT_FORM,
    fullName: user?.name || '',
    businessEmail: user?.email || '',
  });
  const [initialSnapshot, setInitialSnapshot] = useState<string>(toSnapshot({
    ...DEFAULT_FORM,
    fullName: user?.name || '',
    businessEmail: user?.email || '',
  }));

  const currentSnapshot = useMemo(() => toSnapshot(form), [form]);
  const isDirty = currentSnapshot !== initialSnapshot;

  useEffect(() => {
    setIsConfirmed(user?.isProfileConfirmed || false);
  }, [user?.isProfileConfirmed]);

  useEffect(() => {
    const loadProfileData = async () => {
      if (!user?.id) {
        setIsLoadingProfile(false);
        return;
      }

      setIsLoadingProfile(true);
      setSaveError(null);

      try {
        const { data: authData } = await supabase.auth.getUser();
        const authUser = authData.user;
        const metadata = (authUser?.user_metadata || {}) as Record<string, any>;

        const [{ data: userRow }, { data: businessRow }] = await Promise.all([
          supabase
            .from('users')
            .select('first_name,last_name,phone,email')
            .eq('id', user.id)
            .maybeSingle(),
          supabase
            .from('businesses')
            .select('business_name,business_email,business_phone,tax_id,business_type,address_line1')
            .eq('user_id', user.id)
            .maybeSingle(),
        ]);

        const firstName = String((userRow as any)?.first_name || '').trim();
        const lastName = String((userRow as any)?.last_name || '').trim();
        const resolvedName =
          [firstName, lastName].filter(Boolean).join(' ').trim() ||
          String(metadata.full_name || '').trim() ||
          user.name ||
          '';

        const resolvedBusinessEmail =
          String((businessRow as any)?.business_email || '').trim() ||
          String((userRow as any)?.email || '').trim() ||
          String(metadata.business_email || '').trim() ||
          user.email ||
          '';

        const nextForm: ProfileFormState = {
          fullName: resolvedName,
          businessEmail: resolvedBusinessEmail,
          phone:
            String((userRow as any)?.phone || '').trim() ||
            String((businessRow as any)?.business_phone || '').trim() ||
            String(metadata.phone || '').trim(),
          preferredLanguage: String(metadata.preferred_language || 'Shqip').trim() || 'Shqip',
          businessName:
            String((businessRow as any)?.business_name || '').trim() ||
            String(metadata.business_name || '').trim() ||
            user.businessName ||
            '',
          businessType:
            String((businessRow as any)?.business_type || '').trim() ||
            String(metadata.business_type || '').trim(),
          vatId:
            String((businessRow as any)?.tax_id || '').trim() ||
            String(metadata.vat_id || '').trim(),
          businessAddress:
            String((businessRow as any)?.address_line1 || '').trim() ||
            String(metadata.address || '').trim(),
        };

        setForm(nextForm);
        setInitialSnapshot(toSnapshot(nextForm));
      } catch (err: any) {
        console.warn('Profile load warning:', err);
      } finally {
        setIsLoadingProfile(false);
      }
    };

    void loadProfileData();
  }, [user?.email, user?.id, user?.name, user?.businessName]);

  const handleSaveProfile = async (): Promise<boolean> => {
    if (!user?.id) {
      setSaveError('Duhet te jeni te kycur per te ruajtur profilin.');
      return false;
    }

    const fullName = form.fullName.trim();
    if (!fullName) {
      setSaveError('Emri i plote eshte i detyrueshem.');
      return false;
    }

    setIsSaving(true);
    setSaveError(null);
    setSaveSuccess(null);

    try {
      const { firstName, lastName } = splitFullName(fullName);
      const phone = form.phone.trim() || null;
      const businessName = form.businessName.trim();
      const businessType = form.businessType.trim() || null;
      const businessEmail = form.businessEmail.trim() || null;
      const vatId = form.vatId.trim() || null;
      const businessAddress = form.businessAddress.trim() || null;
      const preferredLanguage = form.preferredLanguage.trim() || 'Shqip';

      const { error: authUpdateError } = await supabase.auth.updateUser({
        data: {
          full_name: fullName,
          phone,
          business_name: businessName || null,
          business_type: businessType,
          business_email: businessEmail,
          vat_id: vatId,
          address: businessAddress,
          preferred_language: preferredLanguage,
        },
      });
      if (authUpdateError) throw authUpdateError;

      const { error: userUpdateError } = await supabase
        .from('users')
        .update({
          first_name: firstName || null,
          last_name: lastName || null,
          phone,
          updated_at: new Date().toISOString(),
        })
        .eq('id', user.id);
      if (userUpdateError) throw userUpdateError;

      if (businessName) {
        const { data: existingBusiness, error: businessLookupError } = await supabase
          .from('businesses')
          .select('id')
          .eq('user_id', user.id)
          .maybeSingle();
        if (businessLookupError) throw businessLookupError;

        const businessPayload = {
          business_name: businessName,
          business_email: businessEmail,
          business_phone: phone,
          tax_id: vatId,
          business_type: businessType,
          address_line1: businessAddress,
          updated_at: new Date().toISOString(),
        };

        if ((existingBusiness as any)?.id) {
          const { error: businessUpdateError } = await supabase
            .from('businesses')
            .update(businessPayload)
            .eq('id', (existingBusiness as any).id);
          if (businessUpdateError) throw businessUpdateError;
        } else {
          const { error: businessInsertError } = await supabase.from('businesses').insert({
            user_id: user.id,
            business_name: businessName,
            business_email: businessEmail,
            business_phone: phone,
            tax_id: vatId,
            business_type: businessType,
            address_line1: businessAddress,
          });
          if (businessInsertError) throw businessInsertError;
        }
      }

      const nextSnapshot = toSnapshot(form);
      setInitialSnapshot(nextSnapshot);
      setSaveSuccess('Ndryshimet u ruajten me sukses.');
      onUserUpdate?.({
        name: fullName,
        businessName: businessName || user.businessName,
      });
      return true;
    } catch (err: any) {
      console.error('Profile save error:', err);
      setSaveError(err?.message || 'Ndodhi nje gabim gjate ruajtjes.');
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirm = async () => {
    if (isDirty) {
      const didSave = await handleSaveProfile();
      if (!didSave) return;
    }
    setIsConfirmed(true);
    onConfirmProfile();
  };

  return (
    <div className="flex-1 bg-slate-50 py-8 px-4 md:px-10">
      <div className="max-w-[800px] mx-auto space-y-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex flex-col">
            <h1 className="text-slate-900 text-3xl font-bold leading-none tracking-tight">Profili im</h1>
            <p className="text-slate-500 text-sm font-medium mt-1">Ju lutem rishikoni dhe ruani te gjitha te dhenat para konfirmimit.</p>
          </div>
          {isConfirmed ? (
            <div className="flex items-center gap-2 bg-emerald-100 text-emerald-700 px-4 py-2 rounded-lg border border-emerald-200 shadow-sm animate-in fade-in zoom-in-95">
              <span className="material-symbols-outlined text-xl">verified</span>
              <span className="text-xs font-bold uppercase tracking-widest">Profil i Konfirmuar</span>
            </div>
          ) : (
            <div className="flex items-center gap-2 bg-amber-100 text-amber-700 px-4 py-2 rounded-lg border border-amber-200 shadow-sm animate-pulse">
              <span className="material-symbols-outlined text-xl">warning</span>
              <span className="text-xs font-bold uppercase tracking-widest">Konfirmimi i Nevojshem</span>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 gap-8">
          <div className={`bg-white rounded-lg border ${isConfirmed ? 'border-slate-200' : 'border-amber-200 ring-2 ring-amber-500/10'} shadow-sm overflow-hidden transition-all`}>
            <div className="p-6 border-b border-slate-100 flex items-center gap-4">
              <div className="size-20 rounded-xl border-4 border-slate-50 shadow-sm bg-slate-100 text-slate-500 flex items-center justify-center">
                <span className="material-symbols-outlined !text-4xl">person</span>
              </div>
              <div>
                <h3 className="text-xl font-bold text-slate-900">{form.fullName || user?.name}</h3>
                <p className="text-sm text-slate-500 font-medium">{form.businessEmail || user?.email}</p>
                <span className="inline-block mt-2 px-3 py-1 bg-primary/10 text-primary text-[10px] font-semibold uppercase tracking-widest rounded-full border border-primary/20">
                  Statusi: {user?.role === 'ADMIN' ? 'Administrator' : 'Client i Verifikuar'}
                </span>
              </div>
            </div>
            <div className="p-8 grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-1.5">
                <label className="text-[10px] font-semibold uppercase tracking-widest text-slate-400">Emri i Plote</label>
                <input
                  className="w-full bg-slate-50 border-slate-200 rounded-lg px-4 h-12 text-sm font-medium text-slate-900 focus:ring-2 focus:ring-primary focus:border-primary outline-none transition-all"
                  value={form.fullName}
                  onChange={(e) => setForm((prev) => ({ ...prev, fullName: e.target.value }))}
                  disabled={isLoadingProfile || isSaving}
                  aria-label="Emri i plote"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-[10px] font-semibold uppercase tracking-widest text-slate-400">Email i Biznesit</label>
                <input
                  className="w-full bg-slate-50 border-slate-200 rounded-lg px-4 h-12 text-sm font-medium text-slate-900 focus:ring-2 focus:ring-primary focus:border-primary outline-none transition-all"
                  value={form.businessEmail}
                  onChange={(e) => setForm((prev) => ({ ...prev, businessEmail: e.target.value }))}
                  disabled={isLoadingProfile || isSaving}
                  aria-label="Email i biznesit"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-[10px] font-semibold uppercase tracking-widest text-slate-400">Numri i Telefonit</label>
                <input
                  className="w-full border-slate-200 rounded-lg px-4 h-12 text-sm font-medium text-slate-900 focus:ring-2 focus:ring-primary focus:border-primary outline-none transition-all"
                  placeholder="+355 69 XX XX XXX"
                  value={form.phone}
                  onChange={(e) => setForm((prev) => ({ ...prev, phone: e.target.value }))}
                  disabled={isLoadingProfile || isSaving}
                  aria-label="Numri i telefonit"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-[10px] font-semibold uppercase tracking-widest text-slate-400">Gjuha e Preferuar</label>
                <select
                  className="w-full border-slate-200 rounded-lg px-4 h-12 text-sm font-medium text-slate-900 focus:ring-2 focus:ring-primary focus:border-primary outline-none transition-all"
                  value={form.preferredLanguage}
                  onChange={(e) => setForm((prev) => ({ ...prev, preferredLanguage: e.target.value }))}
                  disabled={isLoadingProfile || isSaving}
                  aria-label="Gjuha e preferuar"
                >
                  <option>Shqip</option>
                  <option>English</option>
                </select>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-6 border-b border-slate-100 flex items-center gap-3">
              <span className="material-symbols-outlined text-primary">domain</span>
              <h3 className="font-bold text-slate-900">Detajet e Biznesit</h3>
            </div>
            <div className="p-8 grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-1.5">
                <label className="text-[10px] font-semibold uppercase tracking-widest text-slate-400">Emri i Subjektit</label>
                <input
                  className="w-full border-slate-200 rounded-lg px-4 h-12 text-sm font-medium text-slate-900 focus:ring-2 focus:ring-primary focus:border-primary outline-none transition-all"
                  placeholder="Nuvetia Sh.p.k"
                  value={form.businessName}
                  onChange={(e) => setForm((prev) => ({ ...prev, businessName: e.target.value }))}
                  disabled={isLoadingProfile || isSaving}
                  aria-label="Emri i subjektit"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-[10px] font-semibold uppercase tracking-widest text-slate-400">NIPT / VAT ID</label>
                <input
                  className="w-full border-slate-200 rounded-lg px-4 h-12 text-sm font-medium text-slate-900 focus:ring-2 focus:ring-primary focus:border-primary outline-none transition-all"
                  placeholder="L12345678Q"
                  value={form.vatId}
                  onChange={(e) => setForm((prev) => ({ ...prev, vatId: e.target.value }))}
                  disabled={isLoadingProfile || isSaving}
                  aria-label="NIPT VAT ID"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-[10px] font-semibold uppercase tracking-widest text-slate-400">Lloji i Biznesit</label>
                <input
                  className="w-full border-slate-200 rounded-lg px-4 h-12 text-sm font-medium text-slate-900 focus:ring-2 focus:ring-primary focus:border-primary outline-none transition-all"
                  placeholder="Shitje me pakice (Retail)"
                  value={form.businessType}
                  onChange={(e) => setForm((prev) => ({ ...prev, businessType: e.target.value }))}
                  disabled={isLoadingProfile || isSaving}
                  aria-label="Lloji i biznesit"
                />
              </div>
              <div className="md:col-span-2 space-y-1.5">
                <label className="text-[10px] font-semibold uppercase tracking-widest text-slate-400">Adresa e Shperndarjes</label>
                <input
                  className="w-full border-slate-200 rounded-lg px-4 h-12 text-sm font-medium text-slate-900 focus:ring-2 focus:ring-primary focus:border-primary outline-none transition-all"
                  placeholder="Rruga e Durresit, Pallati 10, Tirane"
                  value={form.businessAddress}
                  onChange={(e) => setForm((prev) => ({ ...prev, businessAddress: e.target.value }))}
                  disabled={isLoadingProfile || isSaving}
                  aria-label="Adresa e shperndarjes"
                />
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-8 flex flex-col items-center text-center space-y-6">
            <div className="space-y-2">
              <h3 className="text-lg font-bold text-slate-900">Ruajtja dhe Konfirmimi i Profilit</h3>
              <p className="text-sm text-slate-500 max-w-md">
                Fillimisht ruani ndryshimet. Pastaj konfirmoni te dhenat per faturim dhe transport.
              </p>
            </div>

            {saveError && (
              <div className="w-full max-w-sm bg-red-50 border border-red-200 text-red-600 text-sm px-4 py-3 rounded-lg">
                {saveError}
              </div>
            )}
            {saveSuccess && (
              <div className="w-full max-w-sm bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm px-4 py-3 rounded-lg">
                {saveSuccess}
              </div>
            )}

            <button
              onClick={() => void handleSaveProfile()}
              disabled={isSaving || isLoadingProfile || !isDirty}
              className="w-full max-w-sm h-12 bg-slate-900 text-white font-bold rounded-lg shadow-lg hover:bg-slate-800 transition-all disabled:opacity-60 disabled:cursor-not-allowed focus:ring-2 focus:ring-slate-400 focus:ring-offset-2 flex items-center justify-center gap-2"
              aria-label="Ruaj ndryshimet"
            >
              {isSaving ? (
                <>
                  <span className="material-symbols-outlined animate-spin">refresh</span>
                  Duke ruajtur...
                </>
              ) : (
                <>
                  <span className="material-symbols-outlined">save</span>
                  Ruaj ndryshimet
                </>
              )}
            </button>

            {!isConfirmed ? (
              <button
                onClick={() => void handleConfirm()}
                disabled={isSaving || isLoadingProfile}
                className="w-full max-w-sm h-14 bg-primary text-white font-bold rounded-lg shadow-lg shadow-primary/20 hover:bg-blue-600 transition-all flex items-center justify-center gap-3 active:scale-95 disabled:opacity-60 disabled:cursor-not-allowed focus:ring-2 focus:ring-primary focus:ring-offset-2"
                aria-label="Konfirmo te gjitha te dhenat"
              >
                <span className="material-symbols-outlined">how_to_reg</span>
                Konfirmo te gjitha te dhenat
              </button>
            ) : (
              <div className="w-full max-w-sm space-y-4">
                <button
                  onClick={() => onNavigate(Page.CATALOG)}
                  className="w-full h-14 bg-emerald-500 text-white font-bold rounded-lg shadow-lg shadow-emerald-500/20 hover:bg-emerald-600 transition-all flex items-center justify-center gap-3 active:scale-95 focus:ring-2 focus:ring-emerald-400 focus:ring-offset-2"
                  aria-label="Vazhdo te Katalogu"
                >
                  <span className="material-symbols-outlined">shopping_basket</span>
                  Vazhdo te Katalogu
                </button>
                <button
                  onClick={() => setIsConfirmed(false)}
                  className="text-xs font-semibold text-slate-500 hover:text-primary transition-colors focus:outline-none focus:underline"
                  aria-label="Ndrysho te dhenat"
                >
                  Deshironi te ndryshoni te dhenat? Klikoni ketu.
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Profile;
