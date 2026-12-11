import { sendEmail, hasResendKey, renderMergeTags } from "@/lib/email/resend";
import { logEmail } from "@/lib/email/log";
import { EMAIL_PRESETS } from "@/lib/email/presets";

// Email de bienvenue envoyé automatiquement à chaque nouvel inscrit, à la
// fin de l'onboarding (une seule fois par organisation). Réutilise le modèle
// « Bienvenue » du module Marketing : le modifier dans presets.js change
// aussi cet email. Best-effort : n'interrompt jamais le flux appelant.
export async function sendWelcomeEmail(admin, { to, fullName, orgName }) {
  if (!to || !hasResendKey()) return;

  const preset = EMAIL_PRESETS.bienvenue;
  const vars = {
    prenom: (fullName || "").trim().split(/\s+/)[0] || orgName || "cher entrepreneur",
    entreprise: orgName || "votre entreprise",
  };
  const subject = renderMergeTags(preset.subject, vars);

  try {
    await sendEmail({ to, subject, html: renderMergeTags(preset.html, vars) });
    await logEmail(admin, { type: "notification", category: "bienvenue_inscrit", to, name: fullName, subject, status: "envoye" });
  } catch (e) {
    console.error("sendWelcomeEmail failed:", e);
    await logEmail(admin, { type: "notification", category: "bienvenue_inscrit", to, name: fullName, subject, status: "echec", error: e.message });
  }
}
