import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireSuperAdmin } from "./_auth";
import { cleanTier, cleanRate, cleanCode, generateCode } from "@/lib/affiliate";

// POST /api/admin/affiliate — body { profileId, tier, commissionRate, code }
// Crée le lien d'affilié de l'utilisateur choisi (un par organisation), ou
// personnalise celui qui existe déjà : type, commission propre, code.
export async function POST(request) {
  try {
    if (!(await requireSuperAdmin())) return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
    const body = await request.json().catch(() => ({}));

    const rate = cleanRate(body.commissionRate);
    if (rate === undefined) return NextResponse.json({ error: "Commission invalide (entre 0 et 100 %)" }, { status: 400 });
    const wantedCode = body.code ? cleanCode(body.code) : null;
    if (body.code && !wantedCode) {
      return NextResponse.json({ error: "Code invalide : 4 à 20 lettres ou chiffres" }, { status: 400 });
    }

    const admin = createAdminClient();
    const { data: profile } = await admin
      .from("profiles")
      .select("id, full_name, role, organization_id, organizations(name)")
      .eq("id", body.profileId)
      .maybeSingle();
    if (!profile?.organization_id) return NextResponse.json({ error: "Utilisateur introuvable" }, { status: 404 });
    if (!["proprietaire", "administrateur"].includes(profile.role)) {
      return NextResponse.json({ error: "Seul un propriétaire ou un administrateur d'entreprise peut être affilié" }, { status: 400 });
    }

    const fields = { tier: cleanTier(body.tier), commission_rate: rate, profile_id: profile.id, updated_at: new Date().toISOString() };

    const { data: existing } = await admin.from("affiliates").select("id").eq("organization_id", profile.organization_id).maybeSingle();
    if (existing) {
      const patch = wantedCode ? { ...fields, code: wantedCode } : fields;
      const { data, error } = await admin.from("affiliates").update(patch).eq("id", existing.id).select().single();
      if (error?.code === "23505") return NextResponse.json({ error: "Ce code est déjà utilisé" }, { status: 409 });
      if (error) throw error;
      return NextResponse.json({ affiliate: data, created: false });
    }

    let code = wantedCode || generateCode(profile.organizations?.name || profile.full_name);
    for (let attempt = 0; attempt < 5; attempt++) {
      const { data, error } = await admin
        .from("affiliates")
        .insert({ organization_id: profile.organization_id, code, ...fields })
        .select()
        .single();
      if (!error) return NextResponse.json({ affiliate: data, created: true });
      if (error.code !== "23505") throw error;
      if (wantedCode) return NextResponse.json({ error: "Ce code est déjà utilisé" }, { status: 409 });
      code = generateCode(profile.organizations?.name || profile.full_name);
    }
    throw new Error("Impossible de générer un code d'affiliation");
  } catch (e) {
    console.error("POST /api/admin/affiliate error:", e);
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
