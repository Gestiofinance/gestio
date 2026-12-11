// Scénarios de bout en bout du moteur d'import (étape 7), sur une base
// Supabase simulée et les vrais modèles de public/templates/ remplis.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as XLSX from "xlsx";
import { parseFile, headerSignature } from "../src/lib/import/parse.js";
import { IMPORT_MODULES } from "../src/lib/import/schemas.js";
import { runImport, cancelImport, getOverview, resolveImportContext } from "../src/lib/import/engine.js";
import { createFakeDb } from "./helpers/fake-supabase.mjs";

const ORG = "11111111-1111-4111-8111-111111111111";
const OTHER_ORG = "22222222-2222-4222-8222-222222222222";
const OWNER = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const FATOU = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

/** Remplit le modèle officiel : lignes ajoutées sous les 2 lignes d'exemple. */
function filledTemplate(moduleKey, rows) {
  const mod = IMPORT_MODULES[moduleKey];
  const wb = XLSX.read(readFileSync(`public/templates/${mod.templateFile}`), { type: "buffer" });
  const ws = wb.Sheets["Données"];
  XLSX.utils.sheet_add_aoa(ws, rows.map((r) => mod.columns.map((c) => r[c.field] ?? null)), { origin: { r: 3, c: 0 } });
  return XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
}

async function importFile(ctx, moduleKey, buf, fileName = `${moduleKey}.xlsx`) {
  const parsed = parseFile(buf, fileName, moduleKey);
  const columnMapping = { signature: headerSignature(parsed.headers), headers: parsed.headers, columns: parsed.mapping, valueMappings: {}, source: "auto" };
  return { parsed, result: await runImport(ctx, { moduleKey, fileName, parsed, columnMapping }) };
}

function setup() {
  const db = createFakeDb({
    profiles: [
      { id: OWNER, organization_id: ORG, email: "owner@monentreprise.sn", role: "proprietaire" },
      { id: FATOU, organization_id: ORG, email: "fatou@monentreprise.sn", role: "collaborateur" },
    ],
    clients: [
      // client d'une autre entreprise avec le même e-mail : ne doit jamais être touché
      { id: "x1", organization_id: OTHER_ORG, contact_name: "Autre", email: "awa@ndiaye.sn" },
    ],
  });
  const ctx = { db, orgId: ORG, user: { id: OWNER }, platform: false };
  return { db, ctx };
}

const CLIENT_ROWS = [
  { contact_name: "Awa Ndiaye", company_name: "Ndiaye Distribution", email: "AWA@ndiaye.sn", phone: "77 123 45 67", status: "Client" },
  { contact_name: "Moussa Fall", phone: "76 987 65 43", status: "prospect", next_followup_date: "15/01/2026" },
  { contact_name: "Binta Sarr", company_name: "Sarr & Fils", ninea: "005 123 456", type: "particulier" },
];

test("Clients puis Projets : projets reliés au bon client", async () => {
  const { db, ctx } = setup();
  const { parsed, result } = await importFile(ctx, "clients", filledTemplate("clients", CLIENT_ROWS));
  assert.equal(parsed.stats.examples, 2, "les 2 lignes d'exemple du modèle sont repérées");
  assert.equal(result.inserted, 3);
  assert.equal(result.updated, 0);
  const mine = db.tables.clients.filter((c) => c.organization_id === ORG);
  assert.equal(mine.length, 3);
  assert.ok(mine.every((c) => c.import_job_id === result.jobId));
  assert.equal(mine.find((c) => c.contact_name === "Awa Ndiaye").phone, "+221771234567");

  const { result: pr } = await importFile(ctx, "projets", filledTemplate("projets", [
    { name: "Site web", client_name: "  ndiaye   DISTRIBUTION ", budget: "1 500 000 FCFA", status: "En cours" },
    { name: "Audit", client_name: "moussa fall", due_date: "28/02/2026" },
    { name: "Projet orphelin", client_name: "Client inconnu" },
  ]));
  assert.equal(pr.inserted, 3);
  const byName = Object.fromEntries(db.tables.projects.map((p) => [p.name, p]));
  const awa = mine.find((c) => c.contact_name === "Awa Ndiaye");
  const moussa = mine.find((c) => c.contact_name === "Moussa Fall");
  assert.equal(byName["Site web"].client_id, awa.id);
  assert.equal(byName["Site web"].budget, 1500000);
  assert.equal(byName["Site web"].status, "en_cours");
  assert.equal(byName["Audit"].client_id, moussa.id);
  assert.equal(byName["Audit"].status, "a_demarrer");
  assert.equal(byName["Projet orphelin"].client_id, undefined);
  assert.match(pr.warnings[0].message, /Client « Client inconnu » introuvable/);
  assert.ok(db.tables.projects.every((p) => p.organization_id === ORG));
});

test("Réimport du même fichier Clients : 0 créé, mises à jour seulement", async () => {
  const { db, ctx } = setup();
  const buf = filledTemplate("clients", CLIENT_ROWS);
  await importFile(ctx, "clients", buf);
  // le propriétaire a entre-temps passé Moussa en « client » à la main
  db.tables.clients.find((c) => c.contact_name === "Moussa Fall").status = "client";

  const { result } = await importFile(ctx, "clients", buf);
  assert.equal(result.inserted, 0);
  assert.equal(result.updated, 3);
  assert.equal(db.tables.clients.filter((c) => c.organization_id === ORG).length, 3);
  // le client de l'autre entreprise au même e-mail n'est pas touché
  assert.equal(db.tables.clients.find((c) => c.id === "x1").contact_name, "Autre");
  // la valeur saisie dans le fichier est bien appliquée…
  assert.equal(db.tables.clients.find((c) => c.contact_name === "Moussa Fall").status, "prospect");
  // …mais une cellule vide n'écrase rien (Binta : statut vide → reste « prospect » par défaut, pays conservé)
  db.tables.clients.find((c) => c.contact_name === "Binta Sarr").city = "Thiès";
  await importFile(ctx, "clients", buf);
  assert.equal(db.tables.clients.find((c) => c.contact_name === "Binta Sarr").city, "Thiès");

  const jobs = db.tables.import_jobs;
  assert.equal(jobs.length, 3);
  assert.deepEqual([jobs[1].inserted, jobs[1].updated, jobs[1].failed], [0, 3, 0]);
});

test("Fichier avec une date et un e-mail invalides : erreurs signalées, lignes non importées", async () => {
  const { db, ctx } = setup();
  const { parsed, result } = await importFile(ctx, "clients", filledTemplate("clients", [
    { contact_name: "Ok Diallo", email: "ok@diallo.sn" },
    { contact_name: "Mauvais Mail", email: "mauvais@" },
    { contact_name: "Mauvaise Date", next_followup_date: "32/13/2026" },
    { contact_name: "Doublon", email: "ok@diallo.sn" },
  ]));
  assert.deepEqual([parsed.stats.valid, parsed.stats.invalid], [2, 2]);
  const bad = parsed.rows.filter((r) => r.errors.length);
  const emailCol = parsed.headers.findIndex((h) => h.startsWith("E-mail"));
  assert.equal(bad[0].cellErrors[emailCol], "E-mail invalide");
  assert.ok(Object.values(bad[1].cellErrors)[0].startsWith("Date invalide"));

  assert.equal(result.inserted, 1);
  assert.equal(result.failed, 3);
  assert.deepEqual(result.notImported.map((r) => r.rowNumber), [5, 6, 7]);
  assert.match(result.notImported[2].reason, /Doublon de la ligne 4/);
  assert.deepEqual(db.tables.clients.filter((c) => c.organization_id === ORG).map((c) => c.contact_name), ["Ok Diallo"]);
  assert.equal(db.tables.import_jobs[0].errors.filter((e) => e.type === "erreur").length, 3);
});

test("Tâches, Planning et Comptabilité : liens membres/projets et répartition recettes/dépenses", async () => {
  const { db, ctx } = setup();
  await importFile(ctx, "clients", filledTemplate("clients", CLIENT_ROWS));
  await importFile(ctx, "projets", filledTemplate("projets", [{ name: "Site web", client_name: "Ndiaye Distribution" }]));

  const { result: tr } = await importFile(ctx, "taches", filledTemplate("taches", [
    { title: "Maquette", project_name: "site WEB", assignee_email: "Fatou@MonEntreprise.sn", priority: "URGENTE" },
    { title: "Inconnue", assignee_email: "personne@ailleurs.sn" },
  ]));
  assert.equal(tr.inserted, 2);
  const t = db.tables.tasks.find((x) => x.title === "Maquette");
  assert.equal(t.project_id, db.tables.projects[0].id);
  assert.equal(t.assigned_to, FATOU);
  assert.equal(t.priority, "urgente");
  assert.match(tr.warnings[0].message, /personne@ailleurs.sn/);

  const { result: ev } = await importFile(ctx, "planning", filledTemplate("planning", [
    { title: "Réunion", event_date: "05/01/2026", start_time: "9h30", client_name: "Sarr & Fils", participant_emails: "fatou@monentreprise.sn; inconnu@x.sn", event_type: "reunion" },
  ]));
  assert.equal(ev.inserted, 1);
  const e = db.tables.events[0];
  assert.deepEqual([e.event_date, e.start_time, e.event_type], ["2026-01-05", "09:30", "reunion"]);
  assert.deepEqual(e.participant_ids, [FATOU]);
  assert.equal(e.client_id, db.tables.clients.find((c) => c.company_name === "Sarr & Fils").id);

  const { result: cr } = await importFile(ctx, "comptabilite", filledTemplate("comptabilite", [
    { entry_type: "Recette", entry_date: "02/12/2025", amount: "250 000", description: "Conseil", payment_method: "wave", counterparty: "Ndiaye", reference: "R1" },
    { entry_type: "dépense", entry_date: "05/12/2025", amount: "150.000 F", description: "Loyer", category: "loyer" },
    { entry_type: "Dépense", entry_date: "06/12/2025", amount: 5000, description: "Divers" },
  ]));
  assert.deepEqual(cr.detail, { recettes: 1, depenses: 2 });
  assert.equal(db.tables.revenues[0].client_name, "Ndiaye");
  assert.equal(db.tables.expenses[0].amount, 150000);
  assert.equal(db.tables.expenses[1].category, "autre");

  const ov = await getOverview(ctx);
  assert.deepEqual(ov.counts, { clients: 3, projets: 1, taches: 2, planning: 1, comptabilite: 3 });
  assert.equal(ov.jobs.length, 5);
});

test("Annulation d'un import : supprime les lignes créées, pas les clients mis à jour", async () => {
  const { db, ctx } = setup();
  db.tables.clients.push({ id: "c-existant", organization_id: ORG, contact_name: "Awa (déjà là)", email: "awa@ndiaye.sn" });
  const { result } = await importFile(ctx, "clients", filledTemplate("clients", CLIENT_ROWS));
  assert.deepEqual([result.inserted, result.updated], [2, 1]);

  const res = await cancelImport(ctx, result.jobId);
  assert.deepEqual(res, { deleted: 2 });
  const left = db.tables.clients.filter((c) => c.organization_id === ORG);
  assert.deepEqual(left.map((c) => c.id), ["c-existant"]);
  assert.equal(left[0].contact_name, "Awa Ndiaye", "le client mis à jour garde les valeurs du fichier");
  assert.equal(db.tables.import_jobs[0].status, "annule");

  assert.equal((await cancelImport(ctx, result.jobId)).status, 400, "pas de double annulation");
  assert.equal((await cancelImport({ ...ctx, orgId: OTHER_ORG }, result.jobId)).status, 404, "import d'une autre entreprise introuvable");
});

test("Annulation refusée au-delà de 24 h", async () => {
  const { db, ctx } = setup();
  const { result } = await importFile(ctx, "clients", filledTemplate("clients", CLIENT_ROWS));
  db.tables.import_jobs[0].created_at = new Date(Date.now() - 25 * 3600 * 1000).toISOString();
  const res = await cancelImport(ctx, result.jobId);
  assert.equal(res.status, 400);
  assert.equal(db.tables.clients.filter((c) => c.organization_id === ORG).length, 3);
});

// ── Contrôle d'accès (getImportContext) ──

function fakeAuth(user, profile) {
  return {
    auth: { getUser: async () => ({ data: { user } }) },
    from: () => ({ select: () => ({ eq: () => ({ single: async () => ({ data: profile }) }) }) }),
  };
}
const adminDb = createFakeDb({ organizations: [{ id: ORG, name: "Ndiaye SARL" }] });

test("Accès : utilisateur normal refusé sur le chemin équipe Gestio (/admin/imports)", async () => {
  const user = { id: OWNER, app_metadata: {} };
  const ctx = await resolveImportContext(
    { supabase: fakeAuth(user, { organization_id: ORG, role: "proprietaire" }), createAdmin: () => { throw new Error("service_role ne doit pas être utilisée"); } },
    { orgId: ORG },
  );
  assert.equal(ctx.status, 403);
});

test("Accès : collaborateur refusé, propriétaire limité à son organisation", async () => {
  const collab = await resolveImportContext(
    { supabase: fakeAuth({ id: FATOU, app_metadata: {} }, { organization_id: ORG, role: "collaborateur" }), createAdmin: () => adminDb },
  );
  assert.equal(collab.status, 403);
  const anon = await resolveImportContext({ supabase: fakeAuth(null, null), createAdmin: () => adminDb });
  assert.equal(anon.status, 401);
  const owner = await resolveImportContext(
    { supabase: fakeAuth({ id: OWNER, app_metadata: {} }, { organization_id: ORG, role: "proprietaire" }), createAdmin: () => { throw new Error("service_role ne doit pas être utilisée"); } },
  );
  assert.equal(owner.orgId, ORG);
  assert.equal(owner.platform, false);
});

test("Accès : administrateur plateforme → service_role et organisation choisie forcée", async () => {
  const ctx = await resolveImportContext(
    { supabase: fakeAuth({ id: OWNER, app_metadata: { is_super_admin: true } }, null), createAdmin: () => adminDb },
    { orgId: ORG },
  );
  assert.equal(ctx.platform, true);
  assert.equal(ctx.orgId, ORG);
  const { result } = await importFile(ctx, "clients", filledTemplate("clients", CLIENT_ROWS));
  assert.equal(adminDb.tables.import_jobs.at(-1).imported_by_platform, true);
  assert.ok(adminDb.tables.clients.every((c) => c.organization_id === ORG));
  assert.equal(result.inserted, 3);
  const unknown = await resolveImportContext(
    { supabase: fakeAuth({ id: OWNER, app_metadata: { is_super_admin: true } }, null), createAdmin: () => adminDb },
    { orgId: OTHER_ORG },
  );
  assert.equal(unknown.status, 404);
});
