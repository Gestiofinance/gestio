"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { PdfDownloadButton } from "@/components/ui/pdf-download-button";
import { formatCurrency, formatShortDate } from "@/lib/utils";
import { PROJECT_INVOICE_LABELS } from "@/lib/invoices/from-project";
import { Receipt, FilePlus, ExternalLink } from "lucide-react";

const typeLabels = { standard: "Facture", acompte: "Acompte", solde: "Solde", avoir: "Avoir" };
const statusLabels = {
  brouillon: "Brouillon", envoyee: "Envoyée", partiellement_payee: "Partiel",
  payee: "Payée", en_retard: "En retard", annulee: "Annulée",
};
const statusColors = {
  brouillon: "default", envoyee: "primary", partiellement_payee: "warning",
  payee: "success", en_retard: "danger", annulee: "default",
};

// Factures d'un projet : liste, téléchargement PDF et génération de la suivante
// (acompte → solde, ou facture unique). Les factures générées sont des factures
// normales, modifiables ensuite dans le module Factures.
export function ProjectInvoices({ project }) {
  const [state, setState] = useState({ loading: true, invoices: [], nextKind: null, error: "" });
  const [reloadKey, setReloadKey] = useState(0);
  const [generating, setGenerating] = useState(false);
  const [lastCreated, setLastCreated] = useState(null);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/projects/${project.id}/invoices`)
      .then((r) => r.json().then((d) => ({ ok: r.ok, d })))
      .then(({ ok, d }) => {
        if (cancelled) return;
        setState(ok
          ? { loading: false, invoices: d.invoices || [], nextKind: d.nextKind, error: "" }
          : { loading: false, invoices: [], nextKind: null, error: d.error || "Impossible de charger les factures" });
      })
      .catch(() => { if (!cancelled) setState({ loading: false, invoices: [], nextKind: null, error: "Impossible de charger les factures" }); });
    return () => { cancelled = true; };
  }, [project.id, reloadKey]);

  async function generate() {
    setGenerating(true);
    setState((s) => ({ ...s, error: "" }));
    try {
      const res = await fetch(`/api/projects/${project.id}/invoices`, { method: "POST" });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "La génération a échoué");
      setLastCreated(d.invoice?.id || null);
      setReloadKey((k) => k + 1);
    } catch (e) {
      setState((s) => ({ ...s, error: e.message }));
    }
    setGenerating(false);
  }

  const missing = !project.client_id ? "Associez un client au projet pour pouvoir le facturer."
    : !(Number(project.budget) > 0) ? "Renseignez le budget du projet pour pouvoir le facturer." : "";

  return (
    <div className="rounded-xl border border-slate-200 p-4 space-y-3">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2">
          <Receipt className="w-4 h-4 text-primary-500" />
          <p className="text-sm font-semibold text-foreground">Factures du projet</p>
        </div>
        {state.nextKind && !missing && (
          <Button size="sm" onClick={generate} disabled={generating}>
            <FilePlus className="w-4 h-4" /> {generating ? "Génération..." : PROJECT_INVOICE_LABELS[state.nextKind]}
          </Button>
        )}
      </div>

      {state.nextKind === "acompte" && !missing && (
        <p className="text-xs text-muted">
          La facture d&apos;acompte de {formatCurrency(project.deposit_amount)} sera enregistrée comme payée
          {project.deposit_date ? ` le ${formatShortDate(project.deposit_date)}` : ""}. Vous pourrez ensuite générer la facture de solde.
        </p>
      )}
      {missing && <p className="text-xs text-warning-600">{missing}</p>}
      {state.error && <p className="text-xs text-danger-600">{state.error}</p>}

      {state.loading ? (
        <p className="text-xs text-muted">Chargement...</p>
      ) : state.invoices.length === 0 ? (
        <p className="text-xs text-muted">Aucune facture pour ce projet.</p>
      ) : (
        <div className="divide-y divide-slate-100">
          {state.invoices.map((inv) => (
            <div key={inv.id} className={`flex items-center justify-between gap-3 py-2 ${inv.id === lastCreated ? "bg-primary-50/50 -mx-2 px-2 rounded-lg" : ""}`}>
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground">
                  {inv.invoice_number} <span className="text-xs font-normal text-muted">· {typeLabels[inv.type] || inv.type}</span>
                </p>
                <p className="text-xs text-muted">{inv.issue_date ? formatShortDate(inv.issue_date) : "—"} · {formatCurrency(inv.total)}</p>
              </div>
              <div className="flex items-center gap-1 flex-shrink-0">
                <Badge variant={statusColors[inv.status]}>{statusLabels[inv.status] || inv.status}</Badge>
                <PdfDownloadButton type="facture" data={inv} variant="ghost" size="sm" label="" />
              </div>
            </div>
          ))}
        </div>
      )}

      {state.invoices.length > 0 && (
        <Link href="/dashboard/factures" className="inline-flex items-center gap-1 text-xs text-primary-500 hover:underline">
          Modifier dans le module Factures <ExternalLink className="w-3 h-3" />
        </Link>
      )}
    </div>
  );
}
