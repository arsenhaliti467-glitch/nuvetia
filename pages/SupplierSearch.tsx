
import React, { useState } from 'react';
import { GoogleGenAI } from "@google/genai";

const SupplierSearch: React.FC = () => {
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<string | null>(null);
  const [sources, setSources] = useState<{ web: { uri: string; title: string } }[]>([]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;

    setLoading(true);
    setResults(null);
    setSources([]);

    try {
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: `Find reputable wholesale suppliers for: ${query}. Provide a structured summary of top 3-5 choices and why they are recommended in Albanian language. Use clear headings.`,
        config: {
          tools: [{ googleSearch: {} }],
        },
      });

      setResults(response.text || "Nuk u gjet asnjë rezultat.");
      const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
      const extractedSources = chunks
        .filter((chunk: any) => chunk.web)
        .map((chunk: any) => chunk);
      setSources(extractedSources);
    } catch (error) {
      console.error("Gabim në kërkim:", error);
      setResults("Na vjen keq, pati një gabim gjatë kërkimit. Ju lutem provoni përsëri.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex-1 px-4 md:px-10 lg:px-20 py-8 bg-slate-50 animate-in fade-in duration-500">
      <div className="max-w-[1000px] mx-auto space-y-8">
        <div className="space-y-2">
          <h1 className="text-slate-900 text-3xl md:text-4xl font-bold leading-tight tracking-[-0.033em]">Kërkimi Global i Furnitorëve</h1>
          <p className="text-slate-500 text-base font-medium">Lidhu me prodhuesit dhe distributorët më të mirë në botë përmes Inteligjencës Artificiale.</p>
        </div>

        <div className="bg-white p-6 md:p-10 rounded-lg border border-slate-200 shadow-xl">
          <form onSubmit={handleSearch} className="flex flex-col md:flex-row gap-4">
            <div className="flex-1 relative group">
              <span className="material-symbols-outlined absolute left-5 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-primary transition-colors">travel_explore</span>
              <input 
                className="w-full pl-14 pr-6 h-14 md:h-16 bg-slate-50 border-slate-100 rounded-lg focus:ring-4 focus:ring-primary/10 transition-all text-base font-bold placeholder:font-medium outline-none"
                placeholder="p.sh. Prodhues pajisjesh bujqësore në Itali..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <button 
              type="submit"
              disabled={loading}
              className="h-14 md:h-16 px-10 bg-primary text-white font-bold rounded-lg shadow-xl shadow-primary/20 hover:bg-blue-600 transition-all disabled:opacity-50 active:scale-95 flex items-center justify-center gap-3"
            >
              {loading ? (
                <>
                  <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                  Duke Procesuar...
                </>
              ) : (
                <>
                  <span>Analizo Furnitorët</span>
                  <span className="material-symbols-outlined">bolt</span>
                </>
              )}
            </button>
          </form>
        </div>

        {results && (
          <div className="space-y-8 animate-in slide-in-from-bottom-8 duration-700">
            <div className="bg-white p-8 md:p-12 rounded-lg border border-slate-200 shadow-2xl relative overflow-hidden">
              <div className="absolute top-0 right-0 size-48 bg-primary/5 blur-[80px] rounded-full"></div>
              <h2 className="text-2xl font-bold mb-8 flex items-center gap-3 text-slate-900 relative z-10">
                <div className="size-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                  <span className="material-symbols-outlined">auto_awesome</span>
                </div>
                Analiza e Inteligjencës
              </h2>
              <div className="prose prose-slate max-w-none text-slate-800 leading-relaxed whitespace-pre-wrap font-medium relative z-10 text-base md:text-lg">
                {results}
              </div>
            </div>

            {sources.length > 0 && (
              <div className="space-y-6">
                <div className="flex items-center gap-3 px-2">
                   <span className="material-symbols-outlined text-primary">link</span>
                   <h3 className="text-xs font-bold text-slate-500 uppercase tracking-[0.2em]">Burime të Verifikuara</h3>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {sources.map((source, idx) => (
                    <a 
                      key={idx} 
                      href={source.web.uri} 
                      target="_blank" 
                      rel="noopener noreferrer"
                      className="group bg-white p-5 rounded-lg border border-slate-200 hover:border-primary hover:shadow-2xl hover:-translate-y-1 transition-all flex items-center justify-between"
                    >
                      <div className="flex flex-col overflow-hidden gap-1">
                        <span className="font-bold text-slate-900 group-hover:text-primary transition-colors truncate text-sm">{source.web.title || "Faqja e Furnitorit"}</span>
                        <span className="text-[10px] text-slate-400 font-mono truncate">{source.web.uri}</span>
                      </div>
                      <div className="size-10 rounded-xl bg-slate-50 text-slate-400 group-hover:bg-primary group-hover:text-white transition-all flex items-center justify-center shrink-0 ml-4 shadow-sm">
                        <span className="material-symbols-outlined text-xl">open_in_new</span>
                      </div>
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {!results && !loading && (
          <div className="py-24 flex flex-col items-center text-center space-y-6 animate-in fade-in duration-1000">
            <div className="size-32 rounded-[2.5rem] bg-slate-100 flex items-center justify-center text-slate-300 border border-slate-50 shadow-inner">
               <span className="material-symbols-outlined !text-7xl">factory</span>
            </div>
            <div className="space-y-2 max-w-sm">
              <p className="text-xl font-bold text-slate-400">Gati për Zbulim</p>
              <p className="text-sm text-slate-400 font-medium">Shkruani kategorinë e mallit ose shtetin ku dëshironi të gjeni furnitorë me shumicë.</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default SupplierSearch;
