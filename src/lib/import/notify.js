// E-mail récapitulatif envoyé au propriétaire quand l'équipe Gestio a importé
// des données pour son entreprise. Best-effort : n'interrompt jamais l'import.
import { sendEmail, hasResendKey } from "@/lib/email/resend";
import { logEmail } from "@/lib/email/log";
import { IMPORT_MODULES } from "./schemas.js";

function esc(s) {
  return String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
}

export async function notifyOwnerOfPlatformImport(admin, { orgId, moduleKey, fileName, result }) {
  if (!hasResendKey()) return;
  let to = null;
  const subject = `Vos données ${IMPORT_MODULES[moduleKey].label} ont été importées dans Gestio`;
  try {
    const { data: owner } = await admin
      .from("profiles")
      .select("full_name, email")
      .eq("organization_id", orgId)
      .eq("role", "proprietaire")
      .limit(1)
      .maybeSingle();
    to = owner?.email;
    if (!to) return;
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "";
    const rows = [
      ["Module", IMPORT_MODULES[moduleKey].label],
      ["Fichier", fileName],
      ["Éléments créés", result.inserted],
      ["Éléments mis à jour", result.updated],
      ["Lignes non importées", result.failed],
    ].map(([k, v]) => `<tr><td style="padding:6px 12px 6px 0;color:#64748b;font-size:13px">${esc(k)}</td><td style="padding:6px 0;color:#1e293b;font-size:13px;font-weight:600">${esc(v)}</td></tr>`).join("");
    const html = `<div style="font-family:'Plus Jakarta Sans','Segoe UI',Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px">
      <p style="font-size:18px;font-weight:700;color:#5E5CE6;margin:0 0 16px">Gestio</p>
      <p style="font-size:14px;color:#1e293b">Bonjour ${esc(owner.full_name || "")},</p>
      <p style="font-size:14px;color:#1e293b">L'équipe Gestio a importé vos données comme convenu. Voici le récapitulatif :</p>
      <table style="width:100%;border-collapse:collapse;margin:12px 0">${rows}</table>
      <p style="font-size:13px;color:#64748b">Retrouvez le détail dans Paramètres → Base de données. Vous pouvez annuler cet import pendant 24 heures.</p>
      ${appUrl ? `<p><a href="${esc(appUrl)}/dashboard/parametres?tab=donnees" style="display:inline-block;background:linear-gradient(135deg,#5E5CE6,#8B5CF6);color:#fff;text-decoration:none;padding:10px 18px;border-radius:14px;font-size:14px;font-weight:600">Voir dans Gestio</a></p>` : ""}
    </div>`;
    await sendEmail({ to, subject, html });
    await logEmail(admin, { type: "notification", category: "import_donnees", to, subject, status: "envoye" });
  } catch (e) {
    console.error("notifyOwnerOfPlatformImport:", e);
    if (to) await logEmail(admin, { type: "notification", category: "import_donnees", to, subject, status: "echec", error: e.message });
  }
}
