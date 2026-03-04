
import React from 'react';
import { Page } from '../types';

interface PrivacyPolicyProps {
  onNavigate: (page: Page) => void;
}

const PrivacyPolicy: React.FC<PrivacyPolicyProps> = ({ onNavigate }) => {
  return (
    <div className="flex-1 bg-slate-50 py-12 px-4 md:px-10">
      <div className="max-w-[800px] mx-auto bg-white rounded-lg border border-slate-200 shadow-sm p-8 md:p-12">
        <button 
          onClick={() => onNavigate(Page.CATALOG)}
          className="flex items-center gap-2 text-primary text-sm font-bold mb-8 hover:underline"
        >
          <span className="material-symbols-outlined text-base">arrow_back</span>
          Kthehu prapa
        </button>

        <h1 className="text-3xl font-bold text-slate-900 mb-6">Politika e Privatësisë</h1>
        <p className="text-slate-500 text-sm mb-10 italic">Përditësuar së fundmi: 24 Tetor 2024</p>

        <div className="space-y-8 text-slate-900 leading-relaxed">
          <section>
            <h2 className="text-xl font-bold mb-3">1. Mbledhja e të Dhënave</h2>
            <p className="text-sm">
              Ne mbledhim të dhëna që janë të nevojshme për funksionimin e marrëdhënies sonë tregtare, duke përfshirë: Emrin e biznesit, NIPT-in, adresat e faturimit dhe transportit, emrat e personave të kontaktit dhe adresat e email-it.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold mb-3">2. Si i Përdorim të Dhënat</h2>
            <p className="text-sm">
              Të dhënat tuaja përdoren ekskluzivisht për:
            </p>
            <ul className="list-disc ml-5 mt-2 space-y-1 text-sm">
              <li>Përpunimin dhe dërgimin e porosive.</li>
              <li>Faturimin tatimor dhe menaxhimin e kredisë.</li>
              <li>Komunikimin rreth statusit të llogarisë.</li>
              <li>Analiza të brendshme për optimizimin e stokut përmes AI.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-bold mb-3">3. Siguria e të Dhënave</h2>
            <p className="text-sm">
              Ne përdorim enkriptim të nivelit industrial për të gjitha transaksionet dhe ruajtjen e të dhënave. Platforma Nuvetia është e mbrojtur me protokolle sigurie të avancuara për të parandaluar qasjen e paautorizuar.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold mb-3">4. Ndarja me Palët e Treta</h2>
            <p className="text-sm">
              Ne nuk i shesim të dhënat tuaja. Ato ndahen vetëm me partnerët logjistikë të domosdoshëm për dërgimin e mallit dhe me organet tatimore sipas kërkesave të ligjit shqiptar.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold mb-3">5. Të Drejtat Tuaja</h2>
            <p className="text-sm">
              Ju keni të drejtë të kërkoni qasje në të dhënat tuaja, korrigjimin e tyre ose fshirjen e llogarisë (duke respektuar detyrimet kontraktuale ekzistuese).
            </p>
          </section>
        </div>

        <div className="mt-12 pt-8 border-t border-slate-100 flex justify-center">
          <p className="text-xs text-slate-500 text-center italic">
            Për çdo shqetësim rreth privatësisë, na shkruani në <span className="font-bold">privacy@nuvetia.al</span>
          </p>
        </div>
      </div>
    </div>
  );
};

export default PrivacyPolicy;
