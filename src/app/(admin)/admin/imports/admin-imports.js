"use client";

import { useEffect, useState } from "react";
import { Search, Building2, ArrowLeft, Loader2 } from "lucide-react";
import { ImportCenter } from "@/components/import/import-center";

export function AdminImports() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    if (query.trim().length < 2) return;
    const t = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(`/api/admin/imports/organizations?q=${encodeURIComponent(query.trim())}`);
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Recherche impossible");
        setResults(json.organizations || []);
        setError("");
      } catch (e) {
        setError(e.message);
      } finally {
        setSearching(false);
      }
    }, 300);
    return () => clearTimeout(t);
  }, [query]);

  return (
    <div className="p-6 lg:p-8 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Imports de données</h1>
        <p className="text-sm text-slate-400">Importez les fichiers Excel d&apos;une entreprise à sa place. L&apos;import apparaîtra chez elle comme « Importé par l&apos;équipe Gestio » et le propriétaire recevra un e-mail récapitulatif.</p>
      </div>

      {!selected ? (
        <div className="max-w-2xl space-y-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Nom de l'entreprise ou e-mail du propriétaire"
              className="w-full rounded-[14px] border border-slate-700 bg-slate-800 py-3 pl-10 pr-4 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-primary-500/40"
            />
            {searching && <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-slate-500" />}
          </div>
          {error && <p className="text-sm text-danger-400">{error}</p>}
          <div className="space-y-2">
            {(query.trim().length >= 2 ? results : []).map((org) => (
              <button
                key={org.id}
                onClick={() => setSelected(org)}
                className="flex w-full items-center gap-3 rounded-xl border border-slate-800 bg-slate-800/60 px-4 py-3 text-left transition-colors hover:border-primary-500/50 hover:bg-slate-800"
              >
                <Building2 className="h-5 w-5 shrink-0 text-primary-400" />
                <div className="min-w-0">
                  <p className="truncate font-medium text-white">{org.name}</p>
                  <p className="truncate text-xs text-slate-400">{[org.owner_name, org.owner_email, org.city].filter(Boolean).join(" · ") || "Propriétaire inconnu"}</p>
                </div>
              </button>
            ))}
            {query.trim().length >= 2 && !searching && !results.length && !error && (
              <p className="text-sm text-slate-500">Aucune entreprise trouvée.</p>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <button onClick={() => setSelected(null)} className="inline-flex items-center gap-2 rounded-[14px] border border-slate-700 px-3 py-2 text-sm text-slate-300 hover:bg-slate-800">
              <ArrowLeft className="h-4 w-4" /> Changer d&apos;entreprise
            </button>
            <p className="text-sm text-slate-300">
              Import pour <span className="font-semibold text-white">{selected.name}</span>
              {selected.owner_email && <span className="text-slate-400"> — {selected.owner_email}</span>}
            </p>
          </div>
          <div className="rounded-2xl bg-slate-50 p-5 sm:p-6">
            <ImportCenter key={selected.id} orgId={selected.id} orgName={selected.name} />
          </div>
        </div>
      )}
    </div>
  );
}
