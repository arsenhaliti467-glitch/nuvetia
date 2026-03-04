
import React, { useState } from 'react';
import { Page } from '../types';

interface TechnicalSupportProps {
  onNavigate: (page: Page) => void;
}

const TechnicalSupport: React.FC<TechnicalSupportProps> = ({ onNavigate }) => {
  const [formSubmitted, setFormSubmitted] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormSubmitted(true);
  };

  const faqs = [
    { q: "Si mund të ndryshoj adresën e transportit?", a: "Mund ta ndryshoni adresën kryesore te seksioni 'Profili'. Për një porosi specifike në proces, ju lutem kontaktoni suportin direkt." },
    { q: "Pse nuk mund të bëj porosi me afat?", a: "Kjo ndodh nëse profili juaj nuk është konfirmuar ende ose nëse keni tejkaluar limitin e kredisë së aprovuar." },
    { q: "Si të shkarkoj faturat e vjetra?", a: "Të gjitha faturat janë të disponueshme te 'Porositë e Mia' duke klikuar butonin 'Fatura' pranë secilës porosi." },
    { q: "A ka një aplikacion mobil?", a: "Platforma Nuvetia është e optimizuar për përdorim në browser-at mobil, duke ofruar përvojë të plotë pa nevojë për instalim." }
  ];

  return (
    <div className="flex-1 bg-slate-50 py-12 px-4 md:px-10">
      <div className="max-w-[1000px] mx-auto space-y-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h1 className="text-slate-900 text-3xl font-bold leading-none tracking-tight">Mbështetja Teknike</h1>
            <p className="text-slate-500 text-sm font-medium mt-1">Ne jemi këtu për t'ju ndihmuar me çdo problem teknik ose operativ.</p>
          </div>
          <button 
            onClick={() => onNavigate(Page.CATALOG)}
            className="flex items-center gap-2 text-primary text-sm font-bold hover:underline"
          >
            <span className="material-symbols-outlined text-base">arrow_back</span>
            Kthehu te Katalogu
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Quick Contact Options */}
          <div className="lg:col-span-1 space-y-4">
            <div className="bg-white p-6 rounded-lg border border-slate-200 shadow-sm">
              <h3 className="font-bold text-slate-900 mb-4">Kontakt i Shpejtë</h3>
              <div className="space-y-4">
                <div className="flex items-center gap-3">
                  <div className="size-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                    <span className="material-symbols-outlined">call</span>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase text-slate-400">Telefon</p>
                    <p className="text-sm font-bold text-slate-900">+355 69 00 00 000</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="size-10 rounded-xl bg-emerald-100 text-emerald-600 flex items-center justify-center">
                    <span className="material-symbols-outlined">mail</span>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase text-slate-400">Email</p>
                    <p className="text-sm font-bold text-slate-900">support@nuvetia.al</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="size-10 rounded-xl bg-amber-100 text-amber-600 flex items-center justify-center">
                    <span className="material-symbols-outlined">schedule</span>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase text-slate-400">Orari</p>
                    <p className="text-sm font-bold text-slate-900">Hën - Pre, 08:00 - 18:00</p>
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-primary p-6 rounded-lg shadow-lg shadow-primary/20 text-white">
              <h4 className="font-bold mb-2 flex items-center gap-2">
                <span className="material-symbols-outlined">chat_bubble</span>
                Live Chat
              </h4>
              <p className="text-xs text-white/80 leading-relaxed mb-4">
                Bisedoni në kohë reale me një nga agjentët tanë të suportit për zgjidhje të menjëhershme.
              </p>
              <button className="w-full h-10 bg-white text-primary font-black text-xs rounded-xl hover:bg-slate-50 transition-colors">
                Fillo Bisedën
              </button>
            </div>
          </div>

          {/* Ticket Submission Form */}
          <div className="lg:col-span-2">
            <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden h-full flex flex-col">
              <div className="p-6 border-b border-slate-50 bg-slate-50/50">
                <h3 className="font-bold text-slate-900">Hapni një Tiket Suporti</h3>
              </div>
              <div className="p-8 flex-1">
                {formSubmitted ? (
                  <div className="h-full flex flex-col items-center justify-center text-center animate-in zoom-in-95 duration-500">
                    <div className="size-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mb-4">
                      <span className="material-symbols-outlined text-3xl">send</span>
                    </div>
                    <h4 className="text-xl font-bold text-slate-900">Mesazhi u dërgua!</h4>
                    <p className="text-sm text-slate-500 mt-2 max-w-xs mx-auto">
                      Agjentët tanë do t'ju kontaktojnë në adresën tuaj të email-it brenda 2 orëve të ardhshme.
                    </p>
                    <button 
                      onClick={() => setFormSubmitted(false)}
                      className="mt-6 text-sm font-bold text-primary hover:underline"
                    >
                      Dërgoni një tjetër mesazh
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Subjekti</label>
                        <select className="w-full rounded-lg border-slate-200 bg-slate-50 text-sm font-bold h-12 focus:ring-primary">
                          <option>Probleme me Faturimin</option>
                          <option>Gabim në Inventar</option>
                          <option>Probleme Teknike me Faqen</option>
                          <option>Pyetje mbi Transportin</option>
                          <option>Tjetër</option>
                        </select>
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Prioriteti</label>
                        <select className="w-full rounded-lg border-slate-200 bg-slate-50 text-sm font-bold h-12 focus:ring-primary">
                          <option>Normal</option>
                          <option>I Lartë</option>
                          <option>Kritik</option>
                        </select>
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Përshkrimi i Problemit</label>
                      <textarea 
                        required
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 text-sm font-medium p-4 focus:ring-primary min-h-[160px]"
                        placeholder="Ju lutem jepni sa më shumë detaje që ne t'ju ndihmojmë më shpejt..."
                      ></textarea>
                    </div>
                    <button type="submit" className="w-full h-12 bg-primary text-white font-bold rounded-lg shadow-lg shadow-primary/20 hover:bg-blue-600 transition-all">
                      Dërgo Tiketin
                    </button>
                  </form>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* FAQ Section */}
        <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-8">
          <h3 className="text-xl font-bold text-slate-900 mb-8 text-center">Pyetjet më të Shpeshta (FAQ)</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {faqs.map((faq, idx) => (
              <div key={idx} className="space-y-2">
                <h4 className="font-bold text-slate-900 flex gap-2">
                  <span className="text-primary">Q:</span>
                  {faq.q}
                </h4>
                <p className="text-sm text-slate-500 leading-relaxed pl-6">
                  {faq.a}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default TechnicalSupport;
