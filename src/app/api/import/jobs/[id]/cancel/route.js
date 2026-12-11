import { NextResponse } from "next/server";
import { getImportContext, cancelImport } from "@/lib/import/server";

// POST /api/import/jobs/:id/cancel — body { orgId? }
// Supprime les lignes créées par cet import (moins de 24 h). Les clients mis à
// jour par l'import ne sont pas restaurés.
export async function POST(request, ctxRoute) {
  try {
    const { id } = await ctxRoute.params;
    const body = await request.json().catch(() => ({}));
    const ctx = await getImportContext({ orgId: body.orgId || undefined });
    if (ctx.error) return NextResponse.json({ error: ctx.error }, { status: ctx.status });
    const res = await cancelImport(ctx, id);
    if (res.error) return NextResponse.json({ error: res.error }, { status: res.status });
    return NextResponse.json(res);
  } catch (e) {
    console.error("import cancel:", e);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}
