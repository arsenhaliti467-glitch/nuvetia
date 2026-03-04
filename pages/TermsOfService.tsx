
import React from 'react';
import { Page } from '../types';

interface TermsOfServiceProps {
  onNavigate: (page: Page) => void;
}

const TermsOfService: React.FC<TermsOfServiceProps> = ({ onNavigate }) => {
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

        <h1 className="text-3xl font-bold text-slate-900 mb-6">Kushtet e Shërbimit</h1>
        <p className="text-slate-500 text-sm mb-10 italic">Përditësuar së fundmi: 24 Tetor 2024</p>

        <div className="space-y-8 text-slate-900 leading-relaxed">
          <section>
            <h2 className="text-xl font-bold mb-3">1. Pranimi i Kushteve</h2>
            <p className="text-sm">
              Duke përdorur platformën B2B Nuvetia, ju pranoni të jeni të lidhur me këto kushte. Kjo platformë është e destinuar vetëm për përdorim tregtar (B2B). Nëse jeni duke përdorur këtë shërbim në emër të një subjekti tregtar, ju vërtetoni se keni autoritetin për të lidhur atë subjekt me këto kushte.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold mb-3">2. Llogaria e Client-it</h2>
            <p className="text-sm">
              Ju jeni përgjegjës për ruajtjen e konfidencialitetit të llogarisë tuaj dhe fjalëkalimit. Çdo aktivitet që kryhet nën llogarinë tuaj do të jetë përgjegjësia juaj direkte. Nuvetia rezervon të drejtën të pezullojë llogaritë që dyshohen për aktivitet mashtrues ose shkelje të termave.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold mb-3">3. Porositë dhe Pagesat</h2>
            <p className="text-sm">
              Të gjitha porositë i nënshtrohen konfirmimit të stokut dhe miratimit të kreditit. Çmimet e shfaqura janë pa TVSH, përveç rasteve kur specifikohet ndryshe. Kushtet e pagesës standarde janë 30 ditë neto (Net 30), pas miratimit të profilit financiar të Client-it.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold mb-3">4. Dërgesa dhe Transporti</h2>
            <p className="text-sm">
              Nuvetia ofron transport standard brenda 3-5 ditëve pune. Përgjegjësia për mallrat kalon tek Client-i në momentin e dorëzimit në pikën e rënë dakord të shpërndarjes. Çdo dëmtim i dukshëm duhet të raportohet brenda 24 orëve nga marrja e mallit.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold mb-3">5. Kthimet</h2>
            <p className="text-sm">
              Kthimet pranohen vetëm për produkte me defekte prodhimi ose gabime në dërgim nga ana jonë. Kërkesat për kthim duhet të bëhen përmes portalit brenda 7 ditëve kalendarike.
            </p>
          </section>
        </div>

        <div className="mt-12 pt-8 border-t border-slate-100 flex justify-center">
          <p className="text-xs text-slate-500 text-center">
            Për pyetje të mëtejshme rreth termave juridikë, ju lutem kontaktoni departamentin tonë ligjor në <span className="font-bold">legal@nuvetia.al</span>
          </p>
        </div>
      </div>
    </div>
  );
};

export default TermsOfService;
