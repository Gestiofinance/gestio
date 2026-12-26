// Prépare la prochaine facture d'un projet, selon ce qui a déjà été facturé :
//   1. aucune facture + acompte reçu  → facture d'ACOMPTE (montant de l'acompte,
//      déjà encaissée à la date de l'acompte) ;
//   2. aucune facture, pas d'acompte  → facture STANDARD du budget complet ;
//   3. facture(s) d'acompte seulement → facture de SOLDE du reliquat ;
//   4. sinon                          → projet déjà entièrement facturé.
// Fonction pure : aucun accès base, testée dans tests/project-invoice.test.mjs.

const num = (v) => Number(v) || 0;
const addDays = (isoDate, days) => {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

export function nextProjectInvoiceKind(project, existing = []) {
  const active = existing.filter((i) => i.status !== "annulee");
  const budget = num(project.budget);
  if (active.length === 0) return num(project.deposit_amount) > 0 ? "acompte" : "standard";
  const onlyDeposits = active.every((i) => i.type === "acompte");
  const invoiced = active.reduce((s, i) => s + num(i.total), 0);
  if (onlyDeposits && budget - invoiced > 0) return "solde";
  return null;
}

export function buildProjectInvoice(project, existing = [], today = new Date().toISOString().slice(0, 10)) {
  const budget = num(project.budget);
  if (budget <= 0) return { error: "Renseignez le budget du projet avant de générer une facture." };
  if (!project.client_id) return { error: "Associez un client au projet avant de générer une facture." };

  const kind = nextProjectInvoiceKind(project, existing);
  if (!kind) return { error: "Ce projet est déjà entièrement facturé. Retrouvez ses factures dans le module Factures." };

  const projectLine = {
    description: project.description ? `${project.name} — ${project.description}` : project.name,
    quantity: 1, unit_price: budget, tax_rate: 0,
  };
  const base = {
    client_id: project.client_id,
    project_id: project.id,
    issue_date: today,
    due_date: addDays(today, 30),
    status: "brouillon",
    discount_type: "amount", discount_value: 0, discount_amount: 0,
    tax_amount: 0, paid_amount: 0,
  };

  if (kind === "standard") {
    return {
      kind,
      invoice: { ...base, type: "standard", subtotal: budget, total: budget },
      lines: [projectLine],
      payment: null,
    };
  }

  if (kind === "acompte") {
    const deposit = Math.min(num(project.deposit_amount), budget);
    const paidOn = project.deposit_date || today;
    return {
      kind,
      // Les articles décrivent le projet complet ; le montant facturé est l'acompte.
      invoice: {
        ...base, type: "acompte", issue_date: paidOn, due_date: paidOn,
        subtotal: budget, total: deposit, project_total_amount: budget,
        status: "payee", paid_amount: deposit,
      },
      lines: [projectLine],
      payment: { amount: deposit, payment_date: paidOn, payment_method: "virement", reference: "Acompte projet" },
    };
  }

  // Solde : projet complet moins les acomptes déjà facturés.
  const deposits = existing.filter((i) => i.status !== "annulee" && i.type === "acompte");
  const alreadyInvoiced = deposits.reduce((s, i) => s + num(i.total), 0);
  const remaining = budget - alreadyInvoiced;
  return {
    kind,
    invoice: { ...base, type: "solde", subtotal: remaining, total: remaining },
    lines: [
      projectLine,
      ...deposits.map((i) => ({
        description: `Acompte déjà versé (facture ${i.invoice_number})`,
        quantity: 1, unit_price: -num(i.total), tax_rate: 0,
      })),
    ],
    payment: null,
  };
}

export const PROJECT_INVOICE_LABELS = {
  acompte: "Générer la facture d'acompte",
  standard: "Générer la facture",
  solde: "Générer la facture de solde",
};
