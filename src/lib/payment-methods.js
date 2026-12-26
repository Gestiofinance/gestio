// Modes de paiement (clés compatibles avec la contrainte CHECK de payments).
export const PAYMENT_METHODS = [
  { value: "wave", label: "Wave" },
  { value: "orange_money", label: "Orange Money" },
  { value: "free_money", label: "Free Money" },
  { value: "especes", label: "Espèces" },
  { value: "virement", label: "Virement bancaire" },
  { value: "cheque", label: "Chèque" },
  { value: "carte_bancaire", label: "Carte bancaire" },
  { value: "bictorys", label: "Bictorys" },
  { value: "autre", label: "Autre (mobile money…)" },
];

export const PAYMENT_METHOD_LABELS = Object.fromEntries(PAYMENT_METHODS.map((m) => [m.value, m.label]));
