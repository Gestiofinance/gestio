import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

// GET /api/admin/imports/organizations?q=… — recherche d'une entreprise par son
// nom ou par l'e-mail de son propriétaire. Réservé aux administrateurs plateforme.
export async function GET(request) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user || user.app_metadata?.is_super_admin !== true) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 403 });
    }
    const q = (new URL(request.url).searchParams.get("q") || "").trim().slice(0, 100);
    if (q.length < 2) return NextResponse.json({ organizations: [] });

    // Échappe les caractères spéciaux des filtres PostgREST / LIKE.
    const safe = q.replace(/[%_,()*\\]/g, " ").trim();
    if (!safe) return NextResponse.json({ organizations: [] });

    const admin = createAdminClient();
    const [{ data: byName }, { data: owners }] = await Promise.all([
      admin.from("organizations").select("id, name, email").ilike("name", `%${safe}%`).limit(20),
      admin.from("profiles").select("organization_id").eq("role", "proprietaire").ilike("email", `%${safe}%`).limit(20),
    ]);
    const ids = new Set([...(byName || []).map((o) => o.id), ...(owners || []).map((o) => o.organization_id).filter(Boolean)]);
    if (!ids.size) return NextResponse.json({ organizations: [] });

    const [{ data: orgs }, { data: ownerProfiles }] = await Promise.all([
      admin.from("organizations").select("id, name, city, created_at").in("id", [...ids]),
      admin.from("profiles").select("organization_id, full_name, email").eq("role", "proprietaire").in("organization_id", [...ids]),
    ]);
    const organizations = (orgs || []).map((o) => {
      const owner = (ownerProfiles || []).find((p) => p.organization_id === o.id);
      return { ...o, owner_name: owner?.full_name || null, owner_email: owner?.email || null };
    });
    return NextResponse.json({ organizations });
  } catch (e) {
    console.error("admin imports search:", e);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}
