import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireSuperAdmin } from "../_auth";

// GET /api/admin/affiliate/users?q=… — utilisateurs pouvant devenir affiliés.
// Seuls les propriétaires et administrateurs d'une organisation ont accès à
// la page Affiliation de leur compte : on ne propose donc qu'eux.
export async function GET(request) {
  try {
    if (!(await requireSuperAdmin())) return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
    const q = (new URL(request.url).searchParams.get("q") || "").trim().slice(0, 100);
    const safe = q.replace(/[%_,()*\\]/g, " ").trim();
    if (safe.length < 2) return NextResponse.json({ users: [] });

    const admin = createAdminClient();
    const [{ data: byPerson }, { data: orgs }] = await Promise.all([
      admin.from("profiles").select("id")
        .in("role", ["proprietaire", "administrateur"])
        .or(`full_name.ilike.%${safe}%,email.ilike.%${safe}%`)
        .limit(20),
      admin.from("organizations").select("id").ilike("name", `%${safe}%`).limit(20),
    ]);
    const { data: byOrg } = orgs?.length
      ? await admin.from("profiles").select("id").in("role", ["proprietaire", "administrateur"]).in("organization_id", orgs.map((o) => o.id)).limit(20)
      : { data: [] };

    const ids = [...new Set([...(byPerson || []), ...(byOrg || [])].map((p) => p.id))].slice(0, 25);
    if (!ids.length) return NextResponse.json({ users: [] });

    const { data: profiles } = await admin
      .from("profiles")
      .select("id, full_name, email, role, organization_id, organizations(name)")
      .in("id", ids);
    const orgIds = (profiles || []).map((p) => p.organization_id).filter(Boolean);
    const { data: affiliates } = orgIds.length
      ? await admin.from("affiliates").select("id, organization_id, code, tier, commission_rate, profile_id").in("organization_id", orgIds)
      : { data: [] };

    const users = (profiles || []).map((p) => ({
      id: p.id,
      fullName: p.full_name,
      email: p.email,
      role: p.role,
      organizationId: p.organization_id,
      organizationName: p.organizations?.name || null,
      affiliate: (affiliates || []).find((a) => a.organization_id === p.organization_id) || null,
    }));
    return NextResponse.json({ users });
  } catch (e) {
    console.error("GET /api/admin/affiliate/users error:", e);
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
