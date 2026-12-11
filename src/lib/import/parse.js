// Lecture et validation des fichiers d'import (.xlsx, .xls, .csv).
// Utilisé à l'identique dans le navigateur (aperçu) et sur le serveur
// (revalidation avant insertion) : aucune dépendance au DOM ni à Node.
import * as XLSX from "xlsx";
import { IMPORT_MODULES } from "./schemas.js";

export const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 Mo
export const ACCEPTED_EXTENSIONS = [".xlsx", ".xls", ".csv"];
export const EXAMPLE_ROWS_COUNT = 2;

// ───────────────────────── Normalisation ─────────────────────────

function stripAccents(s) {
  return String(s).normalize("NFD").replace(/[̀-ͯ]/g, "");
}

// Clé de comparaison des en-têtes : sans majuscules, accents, espaces, « * » ni ponctuation.
export function normalizeKey(s) {
  if (s === null || s === undefined) return "";
  return stripAccents(s).toLowerCase().replace(/[^a-z0-9]/g, "");
}

// Clé de comparaison des valeurs (listes, noms de clients/projets) :
// sans majuscules ni accents, espaces superflus réduits.
export function normalizeValue(s) {
  if (s === null || s === undefined) return "";
  return stripAccents(s)
    .toLowerCase()
    .replace(/[’']/g, "'")
    .replace(/[\s  ]+/g, " ")
    .trim();
}

function isBlank(v) {
  return v === null || v === undefined || (typeof v === "string" && v.trim() === "");
}

// ───────────────────────── Lecture du fichier ─────────────────────────

export function getExtension(fileName) {
  const m = /\.[^.]+$/.exec(String(fileName || "").toLowerCase());
  return m ? m[0] : "";
}

function toUint8(data) {
  if (data instanceof Uint8Array) return data;
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  if (data && data.buffer instanceof ArrayBuffer) return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  throw new Error("Format de données non pris en charge");
}

function decodeCsv(bytes) {
  let text = new TextDecoder("utf-8").decode(bytes);
  // Excel en français enregistre souvent les CSV en Windows-1252.
  if (text.includes("�")) text = new TextDecoder("windows-1252").decode(bytes);
  return text.replace(/^﻿/, "");
}

/**
 * Lit un classeur et renvoie la feuille « Données » (sinon la première).
 * @returns {{ sheetName: string, headers: string[], rows: { rowNumber: number, cells: any[] }[] }}
 */
export function readWorkbook(data, fileName) {
  const ext = getExtension(fileName);
  if (!ACCEPTED_EXTENSIONS.includes(ext)) {
    throw new Error("Format non pris en charge. Utilisez un fichier .xlsx, .xls ou .csv.");
  }
  const bytes = toUint8(data);
  if (bytes.byteLength > MAX_FILE_SIZE) {
    throw new Error("Fichier trop volumineux (5 Mo maximum).");
  }

  // raw: true pour les CSV — sinon SheetJS interprète « 03/04/2025 » au format américain.
  const wb = ext === ".csv"
    ? XLSX.read(decodeCsv(bytes), { type: "string", raw: true })
    : XLSX.read(bytes, { type: "array" });

  const sheetName = wb.SheetNames.find((n) => normalizeKey(n) === "donnees") || wb.SheetNames[0];
  const ws = wb.Sheets[sheetName];
  if (!ws || !ws["!ref"]) return { sheetName, headers: [], rows: [] };

  const startRow = XLSX.utils.decode_range(ws["!ref"]).s.r; // 0 si la feuille commence en ligne 1
  const matrix = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null, blankrows: true });
  if (!matrix.length) return { sheetName, headers: [], rows: [] };

  const headers = (matrix[0] || []).map((h) => (isBlank(h) ? "" : String(h).trim()));
  const rows = [];
  for (let i = 1; i < matrix.length; i++) {
    const cells = headers.map((_, j) => (matrix[i] || [])[j] ?? null);
    if (cells.every(isBlank)) continue; // lignes vides ignorées
    rows.push({ rowNumber: startRow + i + 1, cells });
  }
  return { sheetName, headers, rows };
}

// ───────────────────────── En-têtes ─────────────────────────

function columnKeys(col) {
  return [col.label, col.field, ...(col.aliases || [])].map(normalizeKey);
}

/** Associe chaque en-tête du fichier à un champ du module (ou null). */
export function autoMapHeaders(headers, moduleKey) {
  const mod = IMPORT_MODULES[moduleKey];
  const used = new Set();
  return headers.map((h) => {
    const key = normalizeKey(h);
    if (!key) return null;
    const col = mod.columns.find((c) => !used.has(c.field) && columnKeys(c).includes(key));
    if (!col) return null;
    used.add(col.field);
    return col.field;
  });
}

export function recognitionRatio(headers, mapping) {
  const nonEmpty = headers.filter((h) => normalizeKey(h)).length;
  if (!nonEmpty) return 0;
  return mapping.filter(Boolean).length / nonEmpty;
}

// Signature d'un fichier : ses en-têtes normalisés, triés. Sert à reproposer
// la correspondance enregistrée lors d'un précédent import.
export function headerSignature(headers) {
  return headers.map(normalizeKey).filter(Boolean).sort().join("|");
}

/** Vérifie qu'une correspondance ne contient que des champs du module, sans doublon. */
export function sanitizeMapping(mapping, headers, moduleKey) {
  const mod = IMPORT_MODULES[moduleKey];
  const allowed = new Set(mod.columns.map((c) => c.field));
  const used = new Set();
  return headers.map((_, i) => {
    const f = Array.isArray(mapping) ? mapping[i] : null;
    if (!f || !allowed.has(f) || used.has(f)) return null;
    used.add(f);
    return f;
  });
}

export function missingRequiredFields(mapping, moduleKey) {
  const mod = IMPORT_MODULES[moduleKey];
  return mod.columns.filter((c) => c.required && !mapping.includes(c.field));
}

// ───────────────────────── Valeurs ─────────────────────────

const pad = (n) => String(n).padStart(2, "0");

function isoFromParts(y, m, d) {
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  if (y < 1900 || y > 2100) return null;
  return `${y}-${pad(m)}-${pad(d)}`;
}

function isoFromSerial(serial) {
  if (!Number.isFinite(serial) || serial < 1 || serial > 80000) return null;
  // Époque Excel : 30/12/1899 (intègre le faux 29/02/1900 de Lotus).
  const dt = new Date(Date.UTC(1899, 11, 30) + Math.floor(serial) * 86400000);
  return isoFromParts(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

/** Date : numéro de série Excel, JJ/MM/AAAA (ou JJ-MM-AAAA, JJ.MM.AA) ou AAAA-MM-JJ → « AAAA-MM-JJ ». */
export function parseDate(v) {
  if (isBlank(v)) return { value: null };
  if (v instanceof Date && !isNaN(v)) {
    return { value: isoFromParts(v.getFullYear(), v.getMonth() + 1, v.getDate()) };
  }
  if (typeof v === "number") {
    const iso = isoFromSerial(v);
    return iso ? { value: iso } : { error: "Date invalide" };
  }
  const s = String(v).trim();
  let m = /^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4}|\d{2})$/.exec(s);
  if (m) {
    let y = Number(m[3]);
    if (m[3].length === 2) y += 2000;
    const iso = isoFromParts(y, Number(m[2]), Number(m[1]));
    return iso ? { value: iso } : { error: "Date invalide (format attendu JJ/MM/AAAA)" };
  }
  m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ].*)?$/.exec(s);
  if (m) {
    const iso = isoFromParts(Number(m[1]), Number(m[2]), Number(m[3]));
    return iso ? { value: iso } : { error: "Date invalide (format attendu JJ/MM/AAAA)" };
  }
  if (/^\d+(\.\d+)?$/.test(s)) {
    const iso = isoFromSerial(Number(s));
    if (iso) return { value: iso };
  }
  return { error: "Date invalide (format attendu JJ/MM/AAAA)" };
}

/** Heure : fraction de jour Excel, « 9:30 », « 09:30:00 », « 9h30 », « 9h » → « HH:MM ». */
export function parseTime(v) {
  if (isBlank(v)) return { value: null };
  if (typeof v === "number" && Number.isFinite(v)) {
    const frac = v - Math.floor(v);
    const total = Math.round(frac * 24 * 60);
    if (total >= 24 * 60) return { value: "23:59" };
    return { value: `${pad(Math.floor(total / 60))}:${pad(total % 60)}` };
  }
  const m = /^(\d{1,2})\s*(?:[:h]\s*(\d{2})?)?(?::\d{2})?\s*$/i.exec(String(v).trim());
  if (m) {
    const h = Number(m[1]);
    const min = Number(m[2] || 0);
    if (h < 24 && min < 60) return { value: `${pad(h)}:${pad(min)}` };
  }
  return { error: "Heure invalide (format attendu HH:MM)" };
}

/** Montant : supprime espaces, « F », « FCFA », « XOF », séparateurs de milliers. */
export function parseAmount(v) {
  if (isBlank(v)) return { value: null };
  if (typeof v === "number") {
    if (!Number.isFinite(v) || v < 0) return { error: "Montant invalide" };
    return { value: Math.round(v * 100) / 100 };
  }
  let s = String(v)
    .replace(/[\s  ']/g, "")
    .replace(/(fcfa|cfa|xof|francs?|f)$/i, "")
    .replace(/^(fcfa|cfa|xof)/i, "");
  if (!s) return { error: "Montant invalide" };
  if (s.includes(",") && s.includes(".")) {
    // « 1.500.000,50 » → point = milliers, virgule = décimales
    s = s.replace(/\./g, "").replace(",", ".");
  } else if (s.includes(",")) {
    s = /^\d{1,3}(,\d{3})+$/.test(s) ? s.replace(/,/g, "") : s.replace(",", ".");
  } else if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
    s = s.replace(/\./g, ""); // « 150.000 » → 150000
  }
  if (!/^\d+(\.\d+)?$/.test(s)) return { error: "Montant invalide" };
  return { value: Math.round(Number(s) * 100) / 100 };
}

/** Pourcentage : « 18 % », « 18 », 0,18 (cellule au format %) → 18. */
export function parsePercent(v) {
  if (isBlank(v)) return { value: null };
  if (typeof v === "number") {
    if (!Number.isFinite(v) || v < 0) return { error: "Pourcentage invalide" };
    return { value: v > 0 && v < 1 ? Math.round(v * 10000) / 100 : v };
  }
  const s = String(v).replace(/[\s%  ]/g, "").replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(s)) return { error: "Pourcentage invalide" };
  return { value: Number(s) };
}

/** Téléphone : nettoyé, « +221 » ajouté si aucun indicatif. */
export function parsePhone(v) {
  if (isBlank(v)) return { value: null };
  let s = typeof v === "number" ? String(Math.round(v)) : String(v).trim();
  s = s.replace(/[\s.\-()/  ]/g, "");
  if (s.startsWith("00")) s = "+" + s.slice(2);
  if (!s.startsWith("+")) {
    if (/^221\d{9}$/.test(s)) s = "+" + s;
    else s = "+221" + s.replace(/^0+/, "");
  }
  if (!/^\+\d{8,15}$/.test(s)) {
    return { value: String(v).trim(), warning: "Numéro de téléphone inhabituel, conservé tel quel" };
  }
  return { value: s };
}

const EMAIL_RE = /^[^\s@<>(),;:]+@[^\s@<>(),;:]+\.[a-z]{2,}$/i;

export function parseEmail(v) {
  if (isBlank(v)) return { value: null };
  const s = String(v).trim().toLowerCase();
  return EMAIL_RE.test(s) ? { value: s } : { error: "E-mail invalide" };
}

export function parseEmailList(v) {
  if (isBlank(v)) return { value: [] };
  const parts = String(v).split(/[;,\s]+/).map((p) => p.trim().toLowerCase()).filter(Boolean);
  const valid = parts.filter((p) => EMAIL_RE.test(p));
  const invalid = parts.filter((p) => !EMAIL_RE.test(p));
  return {
    value: [...new Set(valid)],
    warning: invalid.length ? `E-mail(s) ignoré(s) : ${invalid.join(", ")}` : undefined,
  };
}

/** Valeur de liste comparée sans majuscules ni accents (libellé, valeur stockée ou synonyme). */
export function parseList(v, col, valueMap) {
  if (isBlank(v)) return { value: null };
  const key = normalizeValue(v);
  const keyCompact = normalizeKey(v);
  const opt = col.options.find((o) =>
    [o.label, o.value, ...(o.aliases || [])].some((c) => normalizeValue(c) === key || normalizeKey(c) === keyCompact)
  );
  if (opt) return { value: opt.value };
  const mapped = valueMap?.[key];
  if (mapped && col.options.some((o) => o.value === mapped)) return { value: mapped };
  return { error: `Valeur non reconnue. Valeurs possibles : ${col.options.map((o) => o.label).join(", ")}` };
}

function parseText(v) {
  if (isBlank(v)) return { value: null };
  if (v instanceof Date) return { value: v.toISOString().slice(0, 10) };
  return { value: String(v).trim() };
}

export function parseCell(v, col, valueMap) {
  if (col.field === "participant_emails") return parseEmailList(v);
  switch (col.type) {
    case "email": return parseEmail(v);
    case "telephone": return parsePhone(v);
    case "date": return parseDate(v);
    case "heure": return parseTime(v);
    case "montant": return parseAmount(v);
    case "pourcentage": return parsePercent(v);
    case "liste": return parseList(v, col, valueMap);
    default: return parseText(v);
  }
}

// ───────────────────────── Lignes ─────────────────────────

/** Les 2 premières lignes de données d'un modèle Gestio contiennent « Exemple ». */
export function isExampleRow(cells, dataIndex) {
  if (dataIndex >= EXAMPLE_ROWS_COUNT) return false;
  return cells.some((c) => typeof c === "string" && normalizeValue(c).startsWith("exemple"));
}

function displayRaw(v) {
  if (isBlank(v)) return "";
  return String(v);
}

/**
 * Valide toutes les lignes avec une correspondance colonnes → champs.
 * @param {object} p
 * @param {string[]} p.headers
 * @param {{rowNumber:number, cells:any[]}[]} p.rows
 * @param {string} p.moduleKey
 * @param {(string|null)[]} p.mapping  champ Gestio pour chaque colonne du fichier
 * @param {Record<string, Record<string,string>>} [p.valueMappings]  pour les listes : valeur saisie normalisée → valeur stockée
 */
export function parseRows({ headers, rows, moduleKey, mapping, valueMappings = {} }) {
  const mod = IMPORT_MODULES[moduleKey];
  if (!mod) throw new Error("Module inconnu");
  const cleanMapping = sanitizeMapping(mapping, headers, moduleKey);
  const missing = missingRequiredFields(cleanMapping, moduleKey);

  const out = rows.map((row, dataIndex) => {
    const isExample = isExampleRow(row.cells, dataIndex);
    const values = {};
    const errors = [];
    const warnings = [];
    const cellErrors = {}; // index de colonne → message (pour surligner l'aperçu)
    const provided = []; // champs réellement renseignés dans le fichier (hors valeurs par défaut)

    cleanMapping.forEach((field, i) => {
      if (!field) return;
      const col = mod.columns.find((c) => c.field === field);
      const res = parseCell(row.cells[i], col, valueMappings[field]);
      if (res.error) {
        errors.push({ field, column: i, message: `${col.label} : ${res.error}` });
        cellErrors[i] = res.error;
        return;
      }
      if (res.warning) warnings.push({ field, column: i, message: `${col.label} : ${res.warning}` });
      values[field] = res.value;
      if (!isBlank(row.cells[i])) provided.push(field);
    });

    for (const col of mod.columns) {
      if (!col.required) continue;
      const idx = cleanMapping.indexOf(col.field);
      if (idx === -1) {
        errors.push({ field: col.field, column: null, message: `Colonne obligatoire « ${col.label} » absente du fichier` });
      } else if (isBlank(row.cells[idx]) && !cellErrors[idx]) {
        errors.push({ field: col.field, column: idx, message: `${col.label} : champ obligatoire vide` });
        cellErrors[idx] = "Champ obligatoire vide";
      }
    }

    // Valeurs par défaut des listes laissées vides.
    for (const col of mod.columns) {
      if (col.type === "liste" && col.default && (values[col.field] === null || values[col.field] === undefined)) {
        values[col.field] = col.default;
      }
    }

    applyModuleRules(moduleKey, values, warnings);

    return {
      rowNumber: row.rowNumber,
      isExample,
      values,
      raw: headers.reduce((acc, h, i) => { acc[h || `Colonne ${i + 1}`] = displayRaw(row.cells[i]); return acc; }, {}),
      cells: row.cells.map(displayRaw),
      cellErrors,
      provided,
      errors,
      warnings,
    };
  });

  const stats = {
    total: out.length,
    examples: out.filter((r) => r.isExample).length,
    invalid: out.filter((r) => !r.isExample && r.errors.length).length,
    valid: out.filter((r) => !r.isExample && !r.errors.length).length,
    withWarnings: out.filter((r) => !r.isExample && !r.errors.length && r.warnings.length).length,
  };
  return { rows: out, stats, mapping: cleanMapping, missingRequired: missing };
}

function applyModuleRules(moduleKey, values, warnings) {
  if (moduleKey === "projets" && values.start_date && values.due_date && values.start_date > values.due_date) {
    warnings.push({ field: "due_date", column: null, message: "La date d'échéance est antérieure à la date de début" });
  }
  if (moduleKey === "planning" && values.start_time && values.end_time && values.end_time < values.start_time) {
    warnings.push({ field: "end_time", column: null, message: "L'heure de fin est antérieure à l'heure de début" });
  }
  if (moduleKey === "comptabilite") {
    if (values.entry_type === "recette") {
      values.category = null; // la catégorie ne concerne que les dépenses
    } else if (!values.category) {
      values.category = "autre";
    }
  }
}

/** Analyse complète d'un fichier (utilisée côté serveur pour revalider). */
export function parseFile(data, fileName, moduleKey, { mapping, valueMappings } = {}) {
  const sheet = readWorkbook(data, fileName);
  const finalMapping = mapping ? sanitizeMapping(mapping, sheet.headers, moduleKey) : autoMapHeaders(sheet.headers, moduleKey);
  return { ...sheet, ...parseRows({ headers: sheet.headers, rows: sheet.rows, moduleKey, mapping: finalMapping, valueMappings }) };
}
