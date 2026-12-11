// Programme d'affiliation : types proposés et validations partagées entre
// les routes /api/admin/affiliate/* et les pages.

export const AFFILIATE_TIERS = ["Standard", "Premium", "Partenaire", "Ambassadeur"];

// Couleurs des badges (types libres → couleur neutre).
export const TIER_STYLES = {
  Standard: "bg-slate-100 text-slate-700",
  Premium: "bg-amber-50 text-amber-700",
  Partenaire: "bg-primary-50 text-primary-700",
  Ambassadeur: "bg-emerald-50 text-emerald-700",
};

/** Type d'affiliation : un libellé court, « Standard » par défaut. */
export function cleanTier(value) {
  const s = String(value || "").replace(/\s+/g, " ").trim().slice(0, 30);
  if (!s) return "Standard";
  const known = AFFILIATE_TIERS.find((t) => t.toLowerCase() === s.toLowerCase());
  return known || s.charAt(0).toUpperCase() + s.slice(1);
}

/** Taux personnalisé : nombre entre 0 et 100, ou null pour le taux global. */
export function cleanRate(value) {
  if (value === null || value === undefined || value === "") return null;
  const n = parseFloat(String(value).replace(",", "."));
  if (!Number.isFinite(n) || n < 0 || n > 100) return undefined; // invalide
  return Math.round(n * 100) / 100;
}

/** Code d'affilié personnalisé : lettres et chiffres, 4 à 20 caractères. */
export function cleanCode(value) {
  const s = String(value || "")
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
  return s.length >= 4 && s.length <= 20 ? s : null;
}

export function generateCode(name) {
  const base = (name || "GESTIO")
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9]/g, "").toUpperCase().slice(0, 6) || "GESTIO";
  return `${base}${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
}

/** Taux effectivement appliqué à un affilié. */
export function effectiveRate(affiliate, globalRate) {
  return affiliate?.commission_rate !== null && affiliate?.commission_rate !== undefined
    ? Number(affiliate.commission_rate)
    : Number(globalRate);
}
