"use client";

// Onglet « Base de données » : modèles, import, historique.
// Utilisé dans Paramètres (organisation courante) et dans /admin/imports
// (orgId fourni : import par l'équipe Gestio).
import { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { Users, FolderKanban, CheckSquare, Calendar, PieChart, Download, Upload, MessageCircle, Undo2, ShieldCheck, Loader2 } from "lucide-react";
import { IMPORT_MODULES, MODULE_ORDER } from "@/lib/import/schemas";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

const ImportWizard = dynamic(() => import("./import-wizard"), { ssr: false });

const ICONS = { clients: Users, projets: FolderKanban, taches: CheckSquare, planning: Calendar, comptabilite: PieChart };
const STATUS = {
  en_cours: { label: "En cours", cls: "bg-primary-50 text-primary-700" },
  termine: { label: "Terminé", cls: "bg-success-50 text-success-600" },
  echec: { label: "Échec", cls: "bg-danger-50 text-danger-600" },
  annule: { label: "Annulé", cls: "bg-slate-100 text-slate-600" },
};
const CANCEL_WINDOW_MS = 24 * 60 * 60 * 1000;

const btn = "inline-flex items-center justify-center gap-2 rounded-[14px] px-3.5 py-2 text-sm font-semibold transition-all disabled:opacity-50";
const btnPrimary = `${btn} gradient-bg gradient-bg-hover text-white shadow-sm`;
const btnSecondary = `${btn} bg-white text-slate-700 border border-slate-200 hover:bg-slate-50`;

function plural(n, one, many) {
  return `${n} ${n > 1 ? many : one}`;
}

export function ImportCenter({ orgId = null, orgName = null }) {
  const [overview, setOverview] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [activeModule, setActiveModule] = useState(null);
  const [cancelJob, setCancelJob] = useState(null);
  const [cancelling, setCancelling] = useState(false);
  const [notice, setNotice] = useState("");

  const [reloadKey, setReloadKey] = useState(0);
  const load = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    let active = true;
    fetch(`/api/import/overview${orgId ? `?orgId=${orgId}` : ""}`)
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Chargement impossible");
        // Heure de référence pour le délai d'annulation de 24 h.
        if (active) { setOverview({ ...json, loadedAt: Date.now() }); setLoadError(""); }
      })
      .catch((e) => active && setLoadError(e.message));
    return () => { active = false; };
  }, [orgId, reloadKey]);

  async function confirmCancel() {
    if (!cancelJob) return;
    setCancelling(true);
    try {
      const res = await fetch(`/api/import/jobs/${cancelJob.id}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orgId: orgId || undefined }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Annulation impossible");
      setNotice(`Import annulé : ${plural(json.deleted, "élément supprimé", "éléments supprimés")}.`);
      load();
    } catch (e) {
      setNotice(e.message);
    } finally {
      setCancelling(false);
      setCancelJob(null);
    }
  }

  const whatsapp = (process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP || "").replace(/\D/g, "");
  const waMessage = encodeURIComponent(
    `Bonjour l'équipe Gestio, je souhaite que vous importiez mes données dans Gestio${orgName ? ` (entreprise : ${orgName})` : ""}. Je peux vous envoyer mes fichiers Excel.`
  );

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-foreground">Importer vos données</h2>
        <p className="mt-1 text-sm text-muted">
          Téléchargez le modèle, remplissez-le, puis importez-le. Importez dans cet ordre : Clients, Projets, Tâches, Planning, Comptabilité.
        </p>
      </div>

      {loadError && <p className="rounded-xl bg-danger-50 px-4 py-3 text-sm text-danger-600">{loadError}</p>}
      {notice && <p className="rounded-xl bg-primary-50 px-4 py-3 text-sm text-primary-700">{notice}</p>}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {MODULE_ORDER.map((key, idx) => {
          const mod = IMPORT_MODULES[key];
          const Icon = ICONS[key];
          const count = overview?.counts?.[key];
          return (
            <div key={key} className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-start gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl gradient-bg">
                  <Icon className="h-5 w-5 text-white" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-primary-500">Étape {idx + 1}</p>
                  <h3 className="font-semibold text-foreground">{mod.label}</h3>
                </div>
              </div>
              <p className="mt-3 flex-1 text-sm text-slate-600">{mod.description}</p>
              <p className="mt-3 text-sm text-muted">
                {count === undefined ? "…" : count === 0 ? "Aucun élément pour l'instant" : `${plural(count, "élément", "éléments")} déjà dans Gestio`}
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <a href={`/templates/${mod.templateFile}`} download className={btnSecondary}>
                  <Download className="h-4 w-4" /> Télécharger le modèle
                </a>
                <button className={btnPrimary} onClick={() => setActiveModule(key)}>
                  <Upload className="h-4 w-4" /> Importer un fichier
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {!orgId && whatsapp && (
        <div className="flex flex-col gap-4 rounded-2xl border border-primary-200 bg-primary-50 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="font-semibold text-foreground">Vous préférez qu&apos;on le fasse pour vous ?</h3>
            <p className="text-sm text-slate-600">Envoyez-nous vos fichiers : l&apos;équipe Gestio importe vos données à votre place.</p>
          </div>
          <a href={`https://wa.me/${whatsapp}?text=${waMessage}`} target="_blank" rel="noopener noreferrer" className={btnPrimary}>
            <MessageCircle className="h-4 w-4" /> Nous écrire sur WhatsApp
          </a>
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 px-5 py-4">
          <h3 className="font-semibold text-foreground">Historique des imports</h3>
          <p className="text-xs text-muted">10 derniers imports</p>
        </div>
        {!overview ? (
          <div className="flex justify-center py-8"><Loader2 className="h-5 w-5 animate-spin text-slate-400" /></div>
        ) : overview.jobs.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-muted">Aucun import pour l&apos;instant.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase tracking-wide text-slate-500">
                <tr><th className="px-5 py-2.5">Date</th><th className="px-5 py-2.5">Module</th><th className="px-5 py-2.5">Fichier</th><th className="px-5 py-2.5">Résultat</th><th className="px-5 py-2.5" /></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {overview.jobs.map((job) => {
                  const st = STATUS[job.status] || STATUS.termine;
                  const cancellable = job.status === "termine" && job.inserted > 0 && overview.loadedAt - new Date(job.created_at).getTime() < CANCEL_WINDOW_MS;
                  return (
                    <tr key={job.id}>
                      <td className="whitespace-nowrap px-5 py-3 text-slate-600">
                        {new Date(job.created_at).toLocaleString("fr-FR", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}
                      </td>
                      <td className="px-5 py-3 font-medium text-foreground">{IMPORT_MODULES[job.module]?.label || job.module}</td>
                      <td className="max-w-[220px] px-5 py-3">
                        <p className="truncate text-slate-700" title={job.file_name}>{job.file_name}</p>
                        {job.imported_by_platform && (
                          <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-primary-600">
                            <ShieldCheck className="h-3 w-3" /> Importé par l&apos;équipe Gestio
                          </p>
                        )}
                      </td>
                      <td className="px-5 py-3">
                        <span className={`mr-2 inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${st.cls}`}>{st.label}</span>
                        {job.status !== "echec" && (
                          <span className="text-xs text-slate-600">
                            {plural(job.inserted, "créé", "créés")} · {plural(job.updated, "mis à jour", "mis à jour")} · {plural(job.failed, "ignoré", "ignorés")}
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 text-right">
                        {cancellable && (
                          <button className="inline-flex items-center gap-1 text-xs font-semibold text-danger-600 hover:underline" onClick={() => setCancelJob(job)}>
                            <Undo2 className="h-3.5 w-3.5" /> Annuler cet import
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {activeModule && (
        <ImportWizard
          open={!!activeModule}
          moduleKey={activeModule}
          orgId={orgId}
          onClose={() => setActiveModule(null)}
          onImported={load}
        />
      )}

      <ConfirmDialog
        open={!!cancelJob}
        onClose={() => !cancelling && setCancelJob(null)}
        onConfirm={confirmCancel}
        title="Annuler cet import ?"
        confirmLabel={cancelling ? "Annulation…" : "Supprimer les éléments importés"}
        message={cancelJob ? cancelMessage(cancelJob) : ""}
      />
    </div>
  );
}

function cancelMessage(job) {
  let msg = `Les ${job.inserted} élément(s) créé(s) par l'import « ${job.file_name} » seront supprimés définitivement.`;
  if (job.module === "clients" && job.updated > 0) {
    msg += ` Les ${job.updated} client(s) mis à jour ne seront pas restaurés : ils gardent les valeurs du fichier.`;
  }
  if (job.module === "projets") msg += " Les tâches rattachées à ces projets seront aussi supprimées.";
  if (job.module === "clients") msg += " Les projets et événements liés à ces clients seront conservés, sans client.";
  return msg;
}
