import { NextResponse } from "next/server";
import { getImportContext, getOverview } from "@/lib/import/server";

// GET /api/import/overview[?orgId=…] — nombre d'éléments par module + 10 derniers imports.
export async function GET(request) {
  try {
    const orgId = new URL(request.url).searchParams.get("orgId") || undefined;
    const ctx = await getImportContext({ orgId });
    if (ctx.error) return NextResponse.json({ error: ctx.error }, { status: ctx.status });
    const overview = await getOverview(ctx);
    return NextResponse.json({ ...overview, platform: ctx.platform, orgName: ctx.orgName || null });
  } catch (e) {
    console.error("import overview:", e);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}
