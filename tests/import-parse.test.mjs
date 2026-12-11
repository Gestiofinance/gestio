// Tests unitaires de src/lib/import/parse.js — lancer avec : npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import * as XLSX from "xlsx";
import {
  parseDate, parseAmount, parsePhone, parseTime, parsePercent, parseEmail, parseList,
  normalizeKey, autoMapHeaders, recognitionRatio, readWorkbook, parseRows, parseFile, isExampleRow,
} from "../src/lib/import/parse.js";
import { IMPORT_MODULES } from "../src/lib/import/schemas.js";

function xlsxBuffer(aoa, sheetName = "Données") {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["consignes"]]), "Instructions");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), sheetName);
  return XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
}

test("dates : numéro de série Excel", () => {
  assert.deepEqual(parseDate(46037), { value: "2026-01-15" });
  assert.deepEqual(parseDate(45658), { value: "2025-01-01" });
  assert.deepEqual(parseDate("46037"), { value: "2026-01-15" });
});

test("dates : JJ/MM/AAAA et variantes", () => {
  assert.deepEqual(parseDate("15/01/2026"), { value: "2026-01-15" });
  assert.deepEqual(parseDate("5/1/2026"), { value: "2026-01-05" });
  assert.deepEqual(parseDate("15-01-2026"), { value: "2026-01-15" });
  assert.deepEqual(parseDate("15.01.26"), { value: "2026-01-15" });
  assert.deepEqual(parseDate("2026-01-15"), { value: "2026-01-15" });
  assert.deepEqual(parseDate(""), { value: null });
});

test("dates invalides", () => {
  assert.ok(parseDate("31/02/2026").error);
  assert.ok(parseDate("2026/15/01").error);
  assert.ok(parseDate("demain").error);
  assert.ok(parseDate("13/13/2026").error);
});

test("montants : espaces, points, F, FCFA", () => {
  assert.deepEqual(parseAmount("1 500 000 FCFA"), { value: 1500000 });
  assert.deepEqual(parseAmount("1 500 000"), { value: 1500000 });
  assert.deepEqual(parseAmount("150.000 F"), { value: 150000 });
  assert.deepEqual(parseAmount("1.500.000"), { value: 1500000 });
  assert.deepEqual(parseAmount("25000F"), { value: 25000 });
  assert.deepEqual(parseAmount("XOF 7 500"), { value: 7500 });
  assert.deepEqual(parseAmount("1500,50"), { value: 1500.5 });
  assert.deepEqual(parseAmount("1.500.000,75"), { value: 1500000.75 });
  assert.deepEqual(parseAmount(250000), { value: 250000 });
  assert.ok(parseAmount("abc").error);
  assert.ok(parseAmount(-10).error);
});

test("téléphones : nettoyage et +221", () => {
  assert.deepEqual(parsePhone("77 123 45 67"), { value: "+221771234567" });
  assert.deepEqual(parsePhone("77.123.45.67"), { value: "+221771234567" });
  assert.deepEqual(parsePhone("221771234567"), { value: "+221771234567" });
  assert.deepEqual(parsePhone("00221 77 123 45 67"), { value: "+221771234567" });
  assert.deepEqual(parsePhone("+221 76-987-65-43"), { value: "+221769876543" });
  assert.deepEqual(parsePhone(771234567), { value: "+221771234567" });
  assert.deepEqual(parsePhone("+33 6 12 34 56 78"), { value: "+33612345678" });
  const odd = parsePhone("12");
  assert.equal(odd.value, "12");
  assert.ok(odd.warning);
});

test("heures et pourcentages", () => {
  assert.deepEqual(parseTime(0.375), { value: "09:00" });
  assert.deepEqual(parseTime("9h30"), { value: "09:30" });
  assert.deepEqual(parseTime("14:05:00"), { value: "14:05" });
  assert.ok(parseTime("25:00").error);
  assert.deepEqual(parsePercent("18 %"), { value: 18 });
  assert.deepEqual(parsePercent(0.18), { value: 18 });
  assert.deepEqual(parsePercent("2,5"), { value: 2.5 });
});

test("e-mails", () => {
  assert.deepEqual(parseEmail(" Awa@Exemple.SN "), { value: "awa@exemple.sn" });
  assert.ok(parseEmail("awa@").error);
  assert.ok(parseEmail("awa exemple.sn").error);
});

test("listes : sans majuscules ni accents, synonymes", () => {
  const statut = IMPORT_MODULES.projets.columns.find((c) => c.field === "status");
  assert.deepEqual(parseList("TERMINE", statut), { value: "termine" });
  assert.deepEqual(parseList("à démarrer", statut), { value: "a_demarrer" });
  assert.deepEqual(parseList("en_pause", statut), { value: "en_pause" });
  assert.deepEqual(parseList("Livré", statut), { value: "termine" });
  assert.ok(parseList("Peut-être", statut).error);
  assert.deepEqual(parseList("Peut-être", statut, { "peut-etre": "en_pause" }), { value: "en_pause" });
  // une correspondance vers une valeur hors liste est refusée
  assert.ok(parseList("Peut-être", statut, { "peut-etre": "pirate" }).error);
});

test("en-têtes : majuscules, accents, espaces et « * » ignorés", () => {
  assert.equal(normalizeKey("  Téléphone * "), "telephone");
  assert.equal(normalizeKey("NOM DU CONTACT*"), "nomducontact");
  const headers = ["nom du contact *", "E-MAIL", "Téléphone", "Statut*", "Colonne perso"];
  const mapping = autoMapHeaders(headers, "clients");
  assert.deepEqual(mapping, ["contact_name", "email", "phone", "status", null]);
  assert.equal(recognitionRatio(headers, mapping), 0.8);
});

test("lignes d'exemple : 2 premières lignes contenant « Exemple »", () => {
  assert.equal(isExampleRow(["Exemple – Awa", "x"], 0), true);
  assert.equal(isExampleRow(["exemple - Moussa"], 1), true);
  assert.equal(isExampleRow(["Exemple – Awa"], 2), false); // au-delà des 2 premières
  assert.equal(isExampleRow(["Awa Ndiaye"], 0), false);
});

test("lecture xlsx : feuille « Données », lignes vides ignorées, erreurs par ligne", () => {
  const buf = xlsxBuffer([
    ["Nom du contact *", "E-mail", "Téléphone", "Statut", "Prochaine relance"],
    ["Exemple – Awa Ndiaye", "awa@ex.sn", "77 000 00 00", "Client", "15/01/2026"],
    ["Exemple – Moussa Fall", "", "", "Prospect", ""],
    ["Fatou Sow", "fatou@sow.sn", "78 111 22 33", "client", 46037],
    [null, null, null, null, null],
    ["", "pas-un-email", "", "Inconnu", "32/01/2026"],
  ]);
  const sheet = readWorkbook(buf, "clients.xlsx");
  assert.equal(sheet.sheetName, "Données");
  assert.equal(sheet.rows.length, 4); // ligne vide ignorée
  const res = parseRows({ ...sheet, moduleKey: "clients", mapping: autoMapHeaders(sheet.headers, "clients") });
  assert.deepEqual(res.stats, { total: 4, examples: 2, invalid: 1, valid: 1, withWarnings: 0 });
  const ok = res.rows[2];
  assert.equal(ok.rowNumber, 4);
  assert.deepEqual(ok.values, {
    contact_name: "Fatou Sow", email: "fatou@sow.sn", phone: "+221781112233", status: "client",
    next_followup_date: "2026-01-15", type: "entreprise",
  });
  assert.deepEqual(ok.provided.sort(), ["contact_name", "email", "next_followup_date", "phone", "status"]);
  const bad = res.rows[3];
  assert.equal(bad.rowNumber, 6);
  const fields = bad.errors.map((e) => e.field).sort();
  assert.deepEqual(fields, ["contact_name", "email", "next_followup_date", "status"]);
  assert.ok(bad.cellErrors[1].includes("E-mail"));
});

test("csv : point-virgule, dates JJ/MM/AAAA non inversées, Windows-1252", () => {
  const csv = "Type;Date;Montant;Description\nDépense;03/04/2025;12 500 F;Taxi\n";
  const latin1 = Uint8Array.from([...csv].map((c) => c.charCodeAt(0))); // é = 0xE9
  const res = parseFile(latin1, "compta.csv", "comptabilite");
  assert.equal(res.stats.valid, 1);
  assert.deepEqual(res.rows[0].values, {
    entry_type: "depense", entry_date: "2025-04-03", amount: 12500, description: "Taxi", category: "autre",
  });
});

test("colonne obligatoire absente → erreur sur chaque ligne", () => {
  const buf = xlsxBuffer([["E-mail"], ["a@b.sn"]]);
  const res = parseFile(buf, "f.xlsx", "clients");
  assert.equal(res.missingRequired[0].field, "contact_name");
  assert.equal(res.stats.invalid, 1);
});

test("refus des fichiers trop gros ou d'un autre format", () => {
  assert.throws(() => readWorkbook(new Uint8Array(10), "f.pdf"), /Format/);
  assert.throws(() => readWorkbook(new Uint8Array(5 * 1024 * 1024 + 1), "f.xlsx"), /5 Mo/);
});
