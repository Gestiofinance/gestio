"use client";

// Fenêtre d'import : dépôt du modèle rempli → aperçu → résultat.
// Chargé via next/dynamic (ssr: false) pour ne pas alourdir les pages avec SheetJS.
import { useMemo, useRef, useState } from "react";
import * as XLSX from "xlsx";
import { Modal } from "@/components/ui/modal";
import { IMPORT_MODULES } from "@/lib/import/schemas";
import {
  readWorkbook, autoMapHeaders, missingRequiredFields, parseRows, MAX_FILE_SIZE, ACCEPTED_EXTENSIONS, getExtension,
} from "@/lib/import/parse";
import {
  UploadCloud, FileSpreadsheet, AlertTriangle, CheckCircle2, XCircle, Loader2, Download, ArrowLeft, Info,
} from "lucide-react";

const btn = "inline-flex items-center justify-center gap-2 rounded-[14px] px-4 py-2.5 text-sm font-semibold transition-all disabled:opacity-50 disabled:cursor-not-allowed";
const btnPrimary = `${btn} gradient-bg gradient-bg-hover text-white shadow-sm`;
const btnSecondary = `${btn} bg-white text-slate-700 border border-slate-200 hover:bg-slate-50`;

const PREVIEW_ROWS = 20;

export default function ImportWizard({ open, moduleKey, orgId, onClose, onImported }) {
  const mod = IMPORT_MODULES[moduleKey];
  const inputRef = useRef(null);
  const [step, setStep] = useState("upload"); // upload | preview | importing | result
  const [dragOver, setDragOver] = useState(false);
  const [error, setError] = useState("");
  const [file, setFile] = useState(null);
  const [sheet, setSheet] = useState(null); // { headers, rows }
  const [mapping, setMapping] = useState([]);
  const [result, setResult] = useState(null);

  function reset() {
    setStep("upload"); setError(""); setFile(null); setSheet(null); setMapping([]); setResult(null);
  }

  function close() {
    if (step === "importing") return;
    reset();
    onClose();
  }

  async function handleFile(f) {
    setError("");
    if (!f) return;
    if (!ACCEPTED_EXTENSIONS.includes(getExtension(f.name))) {
      setError("Format non pris en charge. Utilisez un fichier .xlsx, .xls ou .csv.");
      return;
    }
    if (f.size > MAX_FILE_SIZE) { setError("Fichier trop volumineux (5 Mo maximum)."); return; }

    let data;
    try {
      data = readWorkbook(new Uint8Array(await f.arrayBuffer()), f.name);
    } catch (e) {
      setError(e.message || "Impossible de lire ce fichier."); return;
    }
    if (!data.rows.length) { setError("Le fichier ne contient aucune ligne de données."); return; }

    // Les colonnes sont reconnues d'après les en-têtes du modèle Gestio.
    const auto = autoMapHeaders(data.headers, moduleKey);
    const missing = missingRequiredFields(auto, moduleKey);
    if (missing.length) {
      setError(`Colonne(s) obligatoire(s) introuvable(s) : ${missing.map((c) => c.label).join(", ")}. Téléchargez le modèle ${mod.label}, remplissez-le sans modifier les titres de colonnes, puis réessayez.`);
      return;
    }
    setFile(f);
    setSheet(data);
    setMapping(auto);
    setStep("preview");
  }

  const parsed = useMemo(() => {
    if (!sheet || !["preview", "importing"].includes(step)) return null;
    return parseRows({ headers: sheet.headers, rows: sheet.rows, moduleKey, mapping });
  }, [sheet, step, moduleKey, mapping]);

  async function launchImport() {
    setStep("importing");
    setError("");
    const form = new FormData();
    form.append("file", file);
    form.append("module", moduleKey);
    if (orgId) form.append("orgId", orgId);
    try {
      const res = await fetch("/api/import/run", { method: "POST", body: form });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "L'import a échoué.");
      setResult(json);
      setStep("result");
      onImported?.();
    } catch (e) {
      setError(e.message);
      setStep("preview");
    }
  }

  if (!mod) return null;

  return (
    <Modal open={open} onClose={close} title={`Importer : ${mod.label}`} size="xl">
      {error && (
        <div className="mb-4 flex items-start gap-2 rounded-xl border border-danger-400/40 bg-danger-50 px-4 py-3 text-sm text-danger-600">
          <XCircle className="w-4 h-4 mt-0.5 shrink-0" /> {error}
        </div>
      )}

      {step === "upload" && (
        <div>
          <div
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => { e.preventDefault(); setDragOver(false); handleFile(e.dataTransfer.files?.[0]); }}
            onClick={() => inputRef.current?.click()}
            className={`cursor-pointer rounded-2xl border-2 border-dashed px-6 py-12 text-center transition-colors ${dragOver ? "border-primary-500 bg-primary-50" : "border-slate-200 hover:border-primary-300 hover:bg-slate-50"}`}
          >
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl gradient-bg">
              <UploadCloud className="h-7 w-7 text-white" />
            </div>
            <p className="font-semibold text-foreground">Glissez votre fichier ici</p>
            <p className="mt-1 text-sm text-muted">ou cliquez pour le choisir — .xlsx, .xls ou .csv, 5 Mo maximum</p>
            <input
              ref={inputRef} type="file" accept=".xlsx,.xls,.csv" className="hidden"
              onChange={(e) => { handleFile(e.target.files?.[0]); e.target.value = ""; }}
            />
          </div>
          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="flex items-start gap-2 text-sm text-slate-600">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary-500" />
              Utilisez le modèle {mod.label} : remplissez l&apos;onglet « Données » sans modifier les titres de colonnes.
            </p>
            <a href={`/templates/${mod.templateFile}`} download className={btnSecondary}>
              <Download className="h-4 w-4" /> Télécharger le modèle
            </a>
          </div>
        </div>
      )}

      {(step === "preview" || step === "importing") && parsed && (
        <PreviewStep
          moduleKey={moduleKey}
          fileName={file?.name}
          parsed={parsed}
          importing={step === "importing"}
          onBack={reset}
          onLaunch={launchImport}
        />
      )}

      {step === "result" && result && (
        <ResultStep moduleKey={moduleKey} fileName={file?.name} result={result} onClose={close} />
      )}
    </Modal>
  );
}

// ───────────────────────── Aperçu ─────────────────────────

function PreviewStep({ moduleKey, fileName, parsed, importing, onBack, onLaunch }) {
  const mod = IMPORT_MODULES[moduleKey];
  const cols = parsed.mapping.map((f, i) => ({ f, i })).filter((c) => c.f);
  const rows = parsed.rows.slice(0, PREVIEW_ROWS);
  const { valid, invalid, examples, withWarnings } = parsed.stats;

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <FileSpreadsheet className="h-5 w-5 text-primary-500" />
        <p className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">{fileName}</p>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <Stat tone="success" label="Lignes valides" value={valid} hint={withWarnings ? `dont ${withWarnings} avec avertissement` : null} />
        <Stat tone="danger" label="Lignes en erreur" value={invalid} hint={invalid ? "ne seront pas importées" : null} />
        <Stat tone="default" label="Lignes d'exemple" value={examples} hint={examples ? "ignorées" : null} />
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-3 py-2.5">Ligne</th>
              {cols.map(({ f, i }) => (
                <th key={i} className="whitespace-nowrap px-3 py-2.5">{mod.columns.find((c) => c.field === f)?.label}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((r) => (
              <tr key={r.rowNumber} className={r.isExample ? "bg-slate-50/70 text-slate-400" : ""}>
                <td className="whitespace-nowrap px-3 py-2 align-top">
                  <span className="inline-flex items-center gap-1.5">
                    {r.isExample ? <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-semibold uppercase text-slate-500">Exemple</span>
                      : r.errors.length ? <XCircle className="h-4 w-4 text-danger-500" />
                        : r.warnings.length ? <span title={r.warnings.map((w) => w.message).join("\n")}><AlertTriangle className="h-4 w-4 text-warning-500" /></span>
                          : <CheckCircle2 className="h-4 w-4 text-success-500" />}
                    {r.rowNumber}
                  </span>
                </td>
                {cols.map(({ i }) => {
                  const err = !r.isExample && r.cellErrors[i];
                  return (
                    <td
                      key={i}
                      title={err || undefined}
                      className={`max-w-[180px] truncate px-3 py-2 align-top ${err ? "cursor-help bg-danger-50 font-medium text-danger-600 ring-1 ring-inset ring-danger-400/50" : ""}`}
                    >
                      {r.cells[i] || (err ? "(vide)" : "")}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {parsed.rows.length > PREVIEW_ROWS && (
        <p className="text-xs text-muted">Aperçu des {PREVIEW_ROWS} premières lignes sur {parsed.rows.length}. Survolez une cellule en rouge pour voir l&apos;erreur.</p>
      )}
      {parsed.rows.some((r) => r.errors.some((e) => e.column === null)) && (
        <p className="text-xs text-danger-600">Certaines erreurs concernent une colonne absente du fichier.</p>
      )}

      <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-between">
        <button className={btnSecondary} onClick={onBack} disabled={importing}><ArrowLeft className="h-4 w-4" /> Changer de fichier</button>
        <button className={btnPrimary} onClick={onLaunch} disabled={importing || valid === 0}>
          {importing ? <><Loader2 className="h-4 w-4 animate-spin" /> Import en cours…</> : `Lancer l'import (${valid} ligne${valid > 1 ? "s" : ""})`}
        </button>
      </div>
    </div>
  );
}

function Stat({ tone, label, value, hint }) {
  const tones = {
    success: "bg-success-50 text-success-600",
    danger: "bg-danger-50 text-danger-600",
    warning: "bg-warning-50 text-warning-600",
    primary: "bg-primary-50 text-primary-700",
    default: "bg-slate-100 text-slate-600",
  };
  return (
    <div className={`rounded-xl px-4 py-3 ${tones[tone]}`}>
      <p className="text-2xl font-bold">{value}</p>
      <p className="text-xs font-medium">{label}</p>
      {hint && <p className="text-[11px] opacity-80">{hint}</p>}
    </div>
  );
}

// ───────────────────────── Résultat ─────────────────────────

function ResultStep({ moduleKey, fileName, result, onClose }) {
  const mod = IMPORT_MODULES[moduleKey];

  function downloadReport() {
    const wb = XLSX.utils.book_new();
    const rows = result.notImported.map((r) => ({ Ligne: r.rowNumber, Raison: r.reason, ...(r.raw || {}) }));
    const ws = XLSX.utils.json_to_sheet(rows.length ? rows : [{ Ligne: "", Raison: "Toutes les lignes ont été importées" }]);
    XLSX.utils.book_append_sheet(wb, ws, "Lignes non importées");
    if (result.warnings.length) {
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(result.warnings.map((w) => ({ Ligne: w.rowNumber, Avertissement: w.message }))), "Avertissements");
    }
    const base = String(fileName || "import").replace(/\.[^.]+$/, "");
    XLSX.writeFile(wb, `Rapport_import_${mod.label}_${base}.xlsx`);
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-2xl gradient-bg"><CheckCircle2 className="h-6 w-6 text-white" /></div>
        <div>
          <p className="font-semibold text-foreground">Import terminé</p>
          <p className="text-sm text-muted">{fileName}</p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat tone="success" label="Créés" value={result.inserted}
          hint={result.detail ? `${result.detail.recettes} recette(s), ${result.detail.depenses} dépense(s)` : null} />
        <Stat tone="primary" label="Mis à jour" value={result.updated} />
        <Stat tone="danger" label="Ignorés (erreurs)" value={result.failed} />
        <Stat tone="warning" label="Avertissements" value={result.warnings.length} />
      </div>

      {result.notImported.length > 0 && (
        <Section title="Lignes non importées" tone="danger" items={result.notImported.map((r) => ({ row: r.rowNumber, text: r.reason }))} />
      )}
      {result.warnings.length > 0 && (
        <Section title="Avertissements (lignes importées)" tone="warning" items={result.warnings.map((w) => ({ row: w.rowNumber, text: w.message }))} />
      )}

      <p className="text-xs text-muted">Vous pouvez annuler cet import pendant 24 heures depuis l&apos;historique.</p>

      <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-between">
        <button className={btnSecondary} onClick={downloadReport}><Download className="h-4 w-4" /> Télécharger le rapport</button>
        <button className={btnPrimary} onClick={onClose}>Fermer</button>
      </div>
    </div>
  );
}

function Section({ title, tone, items }) {
  const color = tone === "danger" ? "text-danger-600" : "text-warning-600";
  return (
    <div>
      <h4 className={`mb-2 text-sm font-semibold ${color}`}>{title}</h4>
      <ul className="max-h-48 space-y-1 overflow-y-auto rounded-xl border border-slate-200 p-3 text-sm">
        {items.slice(0, 100).map((it, i) => (
          <li key={i} className="flex gap-2"><span className="shrink-0 font-medium text-slate-500">Ligne {it.row}</span><span className="text-slate-700">{it.text}</span></li>
        ))}
        {items.length > 100 && <li className="text-muted">… et {items.length - 100} autre(s) — voir le rapport.</li>}
      </ul>
    </div>
  );
}
