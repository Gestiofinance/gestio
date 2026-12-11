import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireSuperAdmin } from "../_auth";
import { cleanTier, cleanRate, cleanCode } from "@/lib/affiliate";

// PUT /api/admin/affiliate/:id — body { status?, tier?, commissionRate?, code? }
export async function PUT(request, { params }) {
  try {
    const { id } = await params;
    if (!(await requireSuperAdmin())) return NextResponse.json({ error: "Accès refusé" }, { status: 403 });

    const body = await request.json().catch(() => ({}));
    const patch = { updated_at: new Date().toISOString() };

    if (body.status !== undefined) {
      if (!["actif", "suspendu"].includes(body.status)) return NextResponse.json({ error: "Statut invalide" }, { status: 400 });
      patch.status = body.status;
    }
    if (body.tier !== undefined) patch.tier = cleanTier(body.tier);
    if (body.commissionRate !== undefined) {
      const rate = cleanRate(body.commissionRate);
      if (rate === undefined) return NextResponse.json({ error: "Commission invalide (entre 0 et 100 %)" }, { status: 400 });
      patch.commission_rate = rate;
    }
    if (body.code !== undefined && body.code !== "") {
      const code = cleanCode(body.code);
      if (!code) return NextResponse.json({ error: "Code invalide : 4 à 20 lettres ou chiffres" }, { status: 400 });
      patch.code = code;
    }

    const admin = createAdminClient();
    const { data: affiliate, error } = await admin.from("affiliates").update(patch).eq("id", id).select().single();
    if (error?.code === "23505") return NextResponse.json({ error: "Ce code est déjà utilisé" }, { status: 409 });
    if (error) throw error;

    return NextResponse.json({ affiliate });
  } catch (e) {
    console.error("PUT /api/admin/affiliate/[id] error:", e);
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
