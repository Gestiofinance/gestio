// Moteur d'import : insertion, dédoublonnage, liens, annulation.
// Sans dépendance à Next.js (testé par tests/import-engine.test.mjs avec une
// base Supabase simulée). Le client `ctx.db` est fourni par server.js.
import { IMPORT_MODULES } from "./schemas.js";
import { normalizeKey, normalizeValue, parsePhone } from "./parse.js";

export const IMPORT_ROLES = ["proprietaire", "administrateur"];
export const BATCH_SIZE = 200;
export const CANCEL_WINDOW_MS = 24 * 60 * 60 * 1000;
export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_STORED_ERRORS = 1000;

/**
 * Contexte d'un appel d'import.
 * - Sans orgId : l'organisation est celle de la session (jamais celle de la
 *   requête ni du fichier) ; le client Supabase utilisé est celui de la
 *   session, donc soumis à la RLS.
 * - Avec orgId : réservé aux administrateurs de la plateforme
 *   (app_metadata.is_super_admin, non modifiable par l'utilisateur) ; client
 *   service_role, organization_id forcé à l'organisation choisie.
 */
export async function resolveImportContext({ supabase, createAdmin }, { orgId: requestedOrgId, requireImportRole = true } = {}) {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Non authentifié", status: 401 };

  if (requestedOrgId) {
    if (user.app_metadata?.is_super_admin !== true) {
      return { error: "Accès réservé à l'équipe Gestio", status: 403 };
    }
    if (!UUID_RE.test(requestedOrgId)) return { error: "Entreprise invalide", status: 400 };
    const admin = createAdmin();
    const { data: org } = await admin.from("organizations").select("id, name").eq("id", requestedOrgId).maybeSingle();
    if (!org) return { error: "Entreprise introuvable", status: 404 };
    return { user, db: admin, orgId: org.id, orgName: org.name, role: "plateforme", canImport: true, platform: true };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("organization_id, role")
    .eq("id", user.id)
    .single();
  if (!profile?.organization_id) return { error: "Organisation introuvable", status: 400 };
  const canImport = IMPORT_ROLES.includes(profile.role);
  if (requireImportRole && !canImport) {
    return { error: "Réservé au propriétaire et aux administrateurs", status: 403 };
  }
  return { user, db: supabase, orgId: profile.organization_id, role: profile.role, canImport, platform: false };
}

// ───────────────────────── Helpers ─────────────────────────

async function fetchAllRows(db, table, columns, orgId) {
  const out = [];
  const page = 1000;
  for (let from = 0; ; from += page) {
    const { data, error } = await db.from(table).select(columns).eq("organization_id", orgId).range(from, from + page - 1);
    if (error) throw new Error(error.message);
    out.push(...(data || []));
    if (!data || data.length < page) break;
  }
  return out;
}

function compact(obj) {
  const out = {};
  for (const [k, v] of Object.entries(obj)) if (v !== null && v !== undefined && v !== "") out[k] = v;
  return out;
}

function phoneKey(p) {
  if (!p) return null;
  const v = parsePhone(p).value;
  const digits = String(v || "").replace(/\D/g, "");
  return digits.length >= 8 ? digits : null;
}

function nineaKey(n) {
  const k = normalizeKey(n);
  return k || null;
}

/** Insère par lots ; si un lot échoue, réessaie ligne par ligne pour isoler les lignes fautives. */
async function insertInBatches(db, table, items, skipped) {
  let inserted = 0;
  for (let i = 0; i < items.length; i += BATCH_SIZE) {
    const chunk = items.slice(i, i + BATCH_SIZE);
    const { error } = await db.from(table).insert(chunk.map((c) => c.record));
    if (!error) { inserted += chunk.length; continue; }
    for (const item of chunk) {
      const { error: e } = await db.from(table).insert(item.record);
      if (e) skipped.push({ rowNumber: item.row.rowNumber, raw: item.row.raw, reason: `Refusé par la base : ${e.message}` });
      else inserted++;
    }
  }
  return inserted;
}

function buildNameIndex(list, fields) {
  const idx = new Map();
  for (const item of list) {
    for (const f of fields) {
      const k = normalizeValue(item[f]);
      if (k && !idx.has(k)) idx.set(k, item.id);
    }
  }
  return idx;
}

// ───────────────────────── Modules ─────────────────────────

async function importClients(ctx, rows, jobId) {
  const { db, orgId } = ctx;
  const existing = await fetchAllRows(db, "clients", "id, email, phone, ninea", orgId);
  const byKey = new Map();
  for (const c of existing) {
    if (c.email) byKey.set("e:" + String(c.email).trim().toLowerCase(), c.id);
    const p = phoneKey(c.phone); if (p) byKey.set("p:" + p, c.id);
    const n = nineaKey(c.ninea); if (n) byKey.set("n:" + n, c.id);
  }

  const seen = new Map(); // clé → numéro de ligne dans le fichier
  const inserts = [];
  const updates = [];
  const skipped = [];
  const fields = IMPORT_MODULES.clients.columns.map((c) => c.field);

  for (const row of rows) {
    const v = row.values;
    const keys = [
      v.email ? "e:" + v.email : null,
      phoneKey(v.phone) ? "p:" + phoneKey(v.phone) : null,
      nineaKey(v.ninea) ? "n:" + nineaKey(v.ninea) : null,
    ].filter(Boolean);

    const dupKey = keys.find((k) => seen.has(k));
    if (dupKey) {
      skipped.push({ rowNumber: row.rowNumber, raw: row.raw, reason: `Doublon de la ligne ${seen.get(dupKey)} du fichier (même e-mail, téléphone ou NINEA)` });
      continue;
    }
    keys.forEach((k) => seen.set(k, row.rowNumber));

    const matchKey = keys.find((k) => byKey.has(k));
    if (matchKey) {
      // Mise à jour : seuls les champs renseignés dans le fichier (une cellule vide n'efface rien).
      const patch = {};
      for (const f of row.provided) if (fields.includes(f) && v[f] !== null && v[f] !== undefined) patch[f] = v[f];
      updates.push({ id: byKey.get(matchKey), patch, row });
    } else {
      inserts.push({ row, record: { ...compact(pick(v, fields)), organization_id: orgId, import_job_id: jobId } });
    }
  }

  const inserted = await insertInBatches(db, "clients", inserts, skipped);
  let updated = 0;
  for (let i = 0; i < updates.length; i += 20) {
    const results = await Promise.all(updates.slice(i, i + 20).map(async (u) => {
      if (!Object.keys(u.patch).length) return true;
      const { error } = await db.from("clients").update(u.patch).eq("id", u.id).eq("organization_id", orgId);
      if (error) skipped.push({ rowNumber: u.row.rowNumber, raw: u.row.raw, reason: `Mise à jour refusée : ${error.message}` });
      return !error;
    }));
    updated += results.filter(Boolean).length;
  }
  return { inserted, updated, skipped, warnings: [] };
}

function pick(obj, fields) {
  const out = {};
  for (const f of fields) if (f in obj) out[f] = obj[f];
  return out;
}

async function loadClientIndex(ctx) {
  const list = await fetchAllRows(ctx.db, "clients", "id, company_name, contact_name", ctx.orgId);
  return buildNameIndex(list, ["company_name", "contact_name"]);
}

async function loadMemberIndex(ctx) {
  const list = await fetchAllRows(ctx.db, "profiles", "id, email", ctx.orgId);
  const idx = new Map();
  for (const m of list) if (m.email) idx.set(String(m.email).trim().toLowerCase(), m.id);
  return idx;
}

async function importProjects(ctx, rows, jobId) {
  const clients = await loadClientIndex(ctx);
  const warnings = [];
  const skipped = [];
  const items = rows.map((row) => {
    const v = row.values;
    let client_id = null;
    if (v.client_name) {
      client_id = clients.get(normalizeValue(v.client_name)) || null;
      if (!client_id) warnings.push({ rowNumber: row.rowNumber, message: `Client « ${v.client_name} » introuvable : projet importé sans client` });
    }
    const record = compact({
      name: v.name, description: v.description, status: v.status,
      start_date: v.start_date, due_date: v.due_date, budget: v.budget, client_id,
    });
    // Projets importés = historique : leur budget n'est pas recopié dans les
    // recettes (déjà saisies ou importées via Comptabilité). Case à cocher
    // « Compter le budget dans le chiffre d'affaires » pour les inclure.
    return { row, record: { ...record, revenue_sync: false, organization_id: ctx.orgId, import_job_id: jobId } };
  });
  const inserted = await insertInBatches(ctx.db, "projects", items, skipped);
  return { inserted, updated: 0, skipped, warnings };
}

async function importTasks(ctx, rows, jobId) {
  const projectsList = await fetchAllRows(ctx.db, "projects", "id, name", ctx.orgId);
  const projects = buildNameIndex(projectsList, ["name"]);
  const members = await loadMemberIndex(ctx);
  const warnings = [];
  const skipped = [];
  const items = rows.map((row) => {
    const v = row.values;
    let project_id = null;
    let assigned_to = null;
    if (v.project_name) {
      project_id = projects.get(normalizeValue(v.project_name)) || null;
      if (!project_id) warnings.push({ rowNumber: row.rowNumber, message: `Projet « ${v.project_name} » introuvable : tâche importée sans projet` });
    }
    if (v.assignee_email) {
      assigned_to = members.get(v.assignee_email) || null;
      if (!assigned_to) warnings.push({ rowNumber: row.rowNumber, message: `Aucun membre de l'équipe avec l'e-mail ${v.assignee_email} : tâche non assignée` });
    }
    const record = compact({
      title: v.title, description: v.description, status: v.status, priority: v.priority,
      due_date: v.due_date, project_id, assigned_to,
    });
    return { row, record: { ...record, organization_id: ctx.orgId, import_job_id: jobId } };
  });
  const inserted = await insertInBatches(ctx.db, "tasks", items, skipped);
  return { inserted, updated: 0, skipped, warnings };
}

async function importEvents(ctx, rows, jobId) {
  const clients = await loadClientIndex(ctx);
  const members = await loadMemberIndex(ctx);
  const warnings = [];
  const skipped = [];
  const items = rows.map((row) => {
    const v = row.values;
    let client_id = null;
    if (v.client_name) {
      client_id = clients.get(normalizeValue(v.client_name)) || null;
      if (!client_id) warnings.push({ rowNumber: row.rowNumber, message: `Client « ${v.client_name} » introuvable : événement importé sans client` });
    }
    const participant_ids = [];
    for (const email of v.participant_emails || []) {
      const id = members.get(email);
      if (id) participant_ids.push(id);
      else warnings.push({ rowNumber: row.rowNumber, message: `Aucun membre de l'équipe avec l'e-mail ${email} : participant ignoré` });
    }
    const record = compact({
      title: v.title, description: v.description, event_type: v.event_type, event_date: v.event_date,
      start_time: v.start_time, end_time: v.end_time, location: v.location, client_id,
    });
    return {
      row,
      record: { ...record, participant_ids, created_by: ctx.user.id, organization_id: ctx.orgId, import_job_id: jobId },
    };
  });
  const inserted = await insertInBatches(ctx.db, "events", items, skipped);
  return { inserted, updated: 0, skipped, warnings };
}

async function importAccounting(ctx, rows, jobId) {
  const skipped = [];
  const revenues = [];
  const expenses = [];
  for (const row of rows) {
    const v = row.values;
    const base = { organization_id: ctx.orgId, import_job_id: jobId };
    if (v.entry_type === "recette") {
      revenues.push({ row, record: { ...compact({
        description: v.description, amount: v.amount, revenue_date: v.entry_date,
        payment_method: v.payment_method, reference: v.reference, client_name: v.counterparty,
      }), ...base } });
    } else {
      expenses.push({ row, record: { ...compact({
        category: v.category || "autre", description: v.description, amount: v.amount, tax_amount: v.tax_amount,
        expense_date: v.entry_date, supplier: v.counterparty, payment_method: v.payment_method,
      }), ...base } });
    }
  }
  const a = await insertInBatches(ctx.db, "revenues", revenues, skipped);
  const b = await insertInBatches(ctx.db, "expenses", expenses, skipped);
  return { inserted: a + b, updated: 0, skipped, warnings: [], detail: { recettes: a, depenses: b } };
}

const HANDLERS = {
  clients: importClients,
  projets: importProjects,
  taches: importTasks,
  planning: importEvents,
  comptabilite: importAccounting,
};

/**
 * Exécute un import à partir d'un fichier déjà revalidé par parseFile().
 * Les lignes d'exemple et les lignes en erreur ne sont jamais insérées.
 */
export async function runImport(ctx, { moduleKey, fileName, parsed, columnMapping }) {
  const { db, orgId, user, platform } = ctx;
  const dataRows = parsed.rows.filter((r) => !r.isExample);
  const validRows = dataRows.filter((r) => !r.errors.length);
  const invalidRows = dataRows.filter((r) => r.errors.length);

  const { data: job, error: jobError } = await db
    .from("import_jobs")
    .insert({
      organization_id: orgId,
      module: moduleKey,
      file_name: String(fileName).slice(0, 255),
      status: "en_cours",
      total_rows: dataRows.length,
      column_mapping: columnMapping || null,
      created_by: user.id,
      imported_by_platform: !!platform,
    })
    .select("id, created_at")
    .single();
  if (jobError) throw new Error(`Impossible de créer l'import : ${jobError.message}`);

  try {
    const res = await HANDLERS[moduleKey]({ ...ctx }, validRows, job.id);

    const notImported = [
      ...invalidRows.map((r) => ({ rowNumber: r.rowNumber, raw: r.raw, reason: r.errors.map((e) => e.message).join(" ; ") })),
      ...res.skipped,
    ].sort((a, b) => a.rowNumber - b.rowNumber);

    const warnings = [
      ...validRows.flatMap((r) => r.warnings.map((w) => ({ rowNumber: r.rowNumber, message: w.message }))),
      ...res.warnings,
    ].sort((a, b) => a.rowNumber - b.rowNumber);

    const stored = [
      ...notImported.map((e) => ({ type: "erreur", row: e.rowNumber, message: e.reason })),
      ...warnings.map((w) => ({ type: "avertissement", row: w.rowNumber, message: w.message })),
    ].slice(0, MAX_STORED_ERRORS);

    await db.from("import_jobs").update({
      status: "termine",
      inserted: res.inserted,
      updated: res.updated,
      failed: notImported.length,
      errors: stored,
    }).eq("id", job.id).eq("organization_id", orgId);

    return {
      jobId: job.id,
      createdAt: job.created_at,
      inserted: res.inserted,
      updated: res.updated,
      failed: notImported.length,
      examples: parsed.rows.length - dataRows.length,
      detail: res.detail || null,
      notImported,
      warnings,
      headers: parsed.headers,
    };
  } catch (e) {
    await db.from("import_jobs").update({
      status: "echec",
      errors: [{ type: "erreur", row: null, message: e.message }],
    }).eq("id", job.id).eq("organization_id", orgId);
    throw e;
  }
}

/** Supprime les lignes créées par un import de moins de 24 h. */
export async function cancelImport(ctx, jobId) {
  const { db, orgId } = ctx;
  if (!UUID_RE.test(jobId)) return { error: "Import introuvable", status: 404 };
  const { data: job } = await db
    .from("import_jobs")
    .select("id, module, status, created_at")
    .eq("id", jobId)
    .eq("organization_id", orgId)
    .maybeSingle();
  if (!job) return { error: "Import introuvable", status: 404 };
  if (job.status !== "termine") return { error: "Cet import ne peut pas être annulé", status: 400 };
  if (Date.now() - new Date(job.created_at).getTime() > CANCEL_WINDOW_MS) {
    return { error: "Un import ne peut être annulé que dans les 24 heures", status: 400 };
  }

  let deleted = 0;
  for (const table of IMPORT_MODULES[job.module].tables) {
    const { count, error } = await db
      .from(table)
      .delete({ count: "exact" })
      .eq("organization_id", orgId)
      .eq("import_job_id", jobId);
    if (error) return { error: `Annulation impossible : ${error.message}`, status: 500 };
    deleted += count || 0;
  }
  await db.from("import_jobs").update({ status: "annule" }).eq("id", jobId).eq("organization_id", orgId);
  return { deleted };
}

/** Nombre d'éléments déjà présents par module + 10 derniers imports. */
export async function getOverview(ctx) {
  const { db, orgId } = ctx;
  const count = async (table) => {
    const { count: c } = await db.from(table).select("id", { count: "exact", head: true }).eq("organization_id", orgId);
    return c || 0;
  };
  const [clients, projets, taches, planning, recettes, depenses, jobsRes] = await Promise.all([
    count("clients"), count("projects"), count("tasks"), count("events"), count("revenues"), count("expenses"),
    db.from("import_jobs")
      .select("id, module, file_name, status, total_rows, inserted, updated, failed, imported_by_platform, created_at")
      .eq("organization_id", orgId)
      .order("created_at", { ascending: false })
      .limit(10),
  ]);
  return {
    counts: { clients, projets, taches, planning, comptabilite: recettes + depenses },
    jobs: jobsRes.data || [],
  };
}
