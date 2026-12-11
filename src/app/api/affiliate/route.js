import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { generateCode, effectiveRate } from "@/lib/affiliate";

const ORG_ADMIN_ROLES = ["proprietaire", "administrateur"];

async function getCaller(admin) {
  const supabaseServer = await createClient();
  const { data: { user } } = await supabaseServer.auth.getUser();
  if (!user) return null;

  const { data: profile } = await admin
    .from("profiles")
    .select("id, organization_id, role")
    .eq("id", user.id)
    .single();

  return { user, profile };
}

export async function GET() {
  try {
    const admin = createAdminClient();
    const caller = await getCaller(admin);
    if (!caller) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
    if (!caller.profile?.organization_id || !ORG_ADMIN_ROLES.includes(caller.profile.role)) {
      return NextResponse.json({ error: "Réservé aux administrateurs" }, { status: 403 });
    }

    const orgId = caller.profile.organization_id;

    let { data: affiliate } = await admin
      .from("affiliates")
      .select("*")
      .eq("organization_id", orgId)
      .maybeSingle();

    if (!affiliate) {
      const { data: org } = await admin.from("organizations").select("name").eq("id", orgId).single();
      let code = generateCode(org?.name);
      let attempts = 0;
      while (!affiliate && attempts < 5) {
        const { data: created, error } = await admin
          .from("affiliates")
          .insert({ organization_id: orgId, code })
          .select()
          .single();
        if (!error) { affiliate = created; break; }
        if (error.code === "23505") { code = generateCode(org?.name); attempts++; continue; }
        throw error;
      }
      if (!affiliate) throw new Error("Impossible de générer un code d'affiliation");
    }

    const sixMonthsAgo = new Date();
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 5, 1);
    sixMonthsAgo.setHours(0, 0, 0, 0);

    const [{ count: clicksCount }, { data: recentClicks }, { data: referred }, { data: commissions }, { data: settingsRows }] = await Promise.all([
      admin.from("affiliate_clicks").select("id", { count: "exact", head: true }).eq("affiliate_id", affiliate.id),
      admin.from("affiliate_clicks").select("created_at").eq("affiliate_id", affiliate.id).gte("created_at", sixMonthsAgo.toISOString()),
      admin.from("organizations").select("id, created_at, subscriptions(status)").eq("referred_by_affiliate_id", affiliate.id),
      admin.from("affiliate_commissions").select("amount, created_at").eq("affiliate_id", affiliate.id),
      admin.from("app_settings").select("key, value").in("key", ["affiliate_commission_rate", "affiliate_min_withdrawal"]),
    ]);

    const settingsMap = {};
    for (const row of settingsRows || []) settingsMap[row.key] = row.value;

    const referredIds = (referred || []).map((o) => o.id);
    const { data: payments } = referredIds.length
      ? await admin.from("subscription_payments").select("amount").eq("status", "completed").in("organization_id", referredIds)
      : { data: [] };

    const referredCount = referred?.length || 0;
    const convertedCount = (referred || []).filter((o) => (o.subscriptions || []).some((s) => s.status === "active")).length;
    const clicks = clicksCount || 0;

    // Série des 6 derniers mois : visites, inscriptions, commissions.
    const monthKey = (d) => { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}`; };
    const months = [];
    for (let i = 0; i < 6; i++) {
      const d = new Date(sixMonthsAgo); d.setMonth(d.getMonth() + i);
      months.push({ month: monthKey(d), clicks: 0, signups: 0, commissions: 0 });
    }
    const byMonth = Object.fromEntries(months.map((m) => [m.month, m]));
    for (const c of recentClicks || []) if (byMonth[monthKey(c.created_at)]) byMonth[monthKey(c.created_at)].clicks++;
    for (const o of referred || []) if (byMonth[monthKey(o.created_at)]) byMonth[monthKey(o.created_at)].signups++;
    for (const c of commissions || []) if (byMonth[monthKey(c.created_at)]) byMonth[monthKey(c.created_at)].commissions += Number(c.amount);

    const thisMonth = months[months.length - 1];
    const globalRate = parseFloat(settingsMap.affiliate_commission_rate) || 10;

    return NextResponse.json({
      affiliate,
      stats: {
        clicks,
        referred: referredCount,
        converted: convertedCount,
        signupRate: clicks ? Math.round((referredCount / clicks) * 1000) / 10 : 0,
        conversionRate: referredCount ? Math.round((convertedCount / referredCount) * 1000) / 10 : 0,
        revenueGenerated: (payments || []).reduce((s, p) => s + Number(p.amount), 0),
        commissionsThisMonth: thisMonth.commissions,
        signupsThisMonth: thisMonth.signups,
      },
      monthly: months,
      tier: affiliate.tier || "Standard",
      customRate: affiliate.commission_rate !== null && affiliate.commission_rate !== undefined,
      commissionRate: effectiveRate(affiliate, globalRate),
      minWithdrawal: parseFloat(settingsMap.affiliate_min_withdrawal) || 10000,
    });
  } catch (e) {
    console.error("GET /api/affiliate error:", e);
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
