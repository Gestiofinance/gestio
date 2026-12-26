import { test } from "node:test";
import assert from "node:assert/strict";
import { buildProjectInvoice, nextProjectInvoiceKind } from "../src/lib/invoices/from-project.js";

const project = { id: "p1", name: "Plateforme e-commerce", client_id: "c1", budget: 200000, deposit_amount: 100000, deposit_date: "2026-12-25" };
const TODAY = "2026-12-26";

test("acompte reçu → facture d'acompte payée à la date de l'acompte", () => {
  const plan = buildProjectInvoice(project, [], TODAY);
  assert.equal(plan.kind, "acompte");
  assert.equal(plan.invoice.total, 100000);
  assert.equal(plan.invoice.project_total_amount, 200000);
  assert.equal(plan.invoice.status, "payee");
  assert.equal(plan.invoice.project_id, "p1");
  assert.deepEqual(plan.payment, { amount: 100000, payment_date: "2026-12-25", payment_method: "virement", reference: "Acompte projet" });
  assert.equal(plan.lines[0].unit_price, 200000);
});

test("après l'acompte → facture de solde du reliquat", () => {
  const existing = [{ type: "acompte", status: "payee", total: 100000, invoice_number: "FAC-2026-0001" }];
  const plan = buildProjectInvoice(project, existing, TODAY);
  assert.equal(plan.kind, "solde");
  assert.equal(plan.invoice.total, 100000);
  assert.equal(plan.lines.reduce((s, l) => s + l.quantity * l.unit_price, 0), 100000);
  assert.equal(plan.invoice.status, "brouillon");
  assert.equal(plan.payment, null);
});

test("sans acompte → facture standard du budget", () => {
  const plan = buildProjectInvoice({ ...project, deposit_amount: null }, [], TODAY);
  assert.equal(plan.kind, "standard");
  assert.equal(plan.invoice.total, 200000);
  assert.equal(plan.invoice.due_date, "2027-01-25");
});

test("projet entièrement facturé ou incomplet → erreur", () => {
  const full = [{ type: "acompte", status: "payee", total: 100000 }, { type: "solde", status: "brouillon", total: 100000 }];
  assert.equal(nextProjectInvoiceKind(project, full), null);
  assert.ok(buildProjectInvoice(project, full, TODAY).error);
  assert.ok(buildProjectInvoice({ ...project, client_id: null }, [], TODAY).error);
  assert.ok(buildProjectInvoice({ ...project, budget: 0 }, [], TODAY).error);
  // une facture annulée ne compte pas
  assert.equal(nextProjectInvoiceKind(project, [{ type: "standard", status: "annulee", total: 200000 }]), "acompte");
});
