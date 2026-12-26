import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { createInvoice } from "@/lib/invoices/create";
import { buildProjectInvoice, nextProjectInvoiceKind } from "@/lib/invoices/from-project";

const INVOICE_FIELDS = "id, invoice_number, type, status, total, paid_amount, issue_date, project_total_amount";

// Charge le projet en vérifiant qu'il appartient à l'organisation de l'utilisateur.
async function loadContext(ctxRoute) {
  const { id } = await ctxRoute.params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Non authentifié", status: 401 };

  const admin = createAdminClient();
  const { data: profile } = await admin.from("profiles").select("organization_id").eq("id", user.id).single();
  const orgId = profile?.organization_id;
  if (!orgId) return { error: "Organisation introuvable", status: 400 };

  const { data: project } = await admin
    .from("projects")
    .select("id, name, description, client_id, budget, deposit_amount, deposit_date")
    .eq("id", id)
    .eq("organization_id", orgId)
    .maybeSingle();
  if (!project) return { error: "Projet introuvable", status: 404 };

  const { data: invoices } = await admin
    .from("invoices")
    .select(INVOICE_FIELDS)
    .eq("project_id", id)
    .eq("organization_id", orgId)
    .order("created_at");

  return { admin, orgId, project, invoices: invoices || [] };
}

// GET /api/projects/:id/invoices — factures du projet + prochaine facture possible
export async function GET(request, ctxRoute) {
  try {
    const ctx = await loadContext(ctxRoute);
    if (ctx.error) return NextResponse.json({ error: ctx.error }, { status: ctx.status });
    return NextResponse.json({ invoices: ctx.invoices, nextKind: nextProjectInvoiceKind(ctx.project, ctx.invoices) });
  } catch (e) {
    console.error("project invoices GET:", e);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}

// POST /api/projects/:id/invoices — génère la prochaine facture du projet
export async function POST(request, ctxRoute) {
  try {
    const ctx = await loadContext(ctxRoute);
    if (ctx.error) return NextResponse.json({ error: ctx.error }, { status: ctx.status });

    const plan = buildProjectInvoice(ctx.project, ctx.invoices);
    if (plan.error) return NextResponse.json({ error: plan.error }, { status: 400 });

    const { invoice, error } = await createInvoice(ctx.admin, ctx.orgId, plan.invoice, plan.lines);
    if (error) return NextResponse.json({ error }, { status: 400 });

    // L'acompte du projet est déjà reçu : on l'enregistre comme paiement.
    if (plan.payment) {
      await ctx.admin.from("payments").insert({ ...plan.payment, organization_id: ctx.orgId, invoice_id: invoice.id });
    }

    return NextResponse.json({ invoice, kind: plan.kind });
  } catch (e) {
    console.error("project invoices POST:", e);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}
