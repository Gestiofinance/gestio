// Création d'une facture et de ses lignes, avec numérotation de l'organisation
// (préfixe-année-séquence). `admin` est un client createAdminClient() : l'appelant
// a déjà vérifié la session et résolu orgId.

export function invoiceItemRows(invoiceId, lines) {
  return lines.map((l, i) => ({
    invoice_id: invoiceId,
    catalog_item_id: l.catalog_item_id || null,
    description: l.description,
    quantity: l.quantity,
    unit_price: l.unit_price,
    tax_rate: l.tax_rate ?? 0,
    total: l.quantity * l.unit_price * (1 + (l.tax_rate ?? 0) / 100),
    sort_order: i,
  }));
}

export async function createInvoice(admin, orgId, invoiceData, lines) {
  const { data: org } = await admin
    .from("organizations")
    .select("invoice_prefix, invoice_next_seq")
    .eq("id", orgId)
    .single();

  const prefix = org?.invoice_prefix || "FAC";
  const seq = org?.invoice_next_seq || 1;
  const number = `${prefix}-${new Date().getFullYear()}-${String(seq).padStart(4, "0")}`;

  const { data: invoice, error } = await admin
    .from("invoices")
    .insert({ ...invoiceData, invoice_number: number, organization_id: orgId })
    .select()
    .single();
  if (error) return { error: error.message };

  if (lines?.length) {
    const { error: itemsError } = await admin.from("invoice_items").insert(invoiceItemRows(invoice.id, lines));
    if (itemsError) console.error("invoice_items insert:", itemsError);
  }

  await admin.from("organizations").update({ invoice_next_seq: seq + 1 }).eq("id", orgId);
  return { invoice };
}
