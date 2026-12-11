// Thématiques de campagnes proposées dans le composeur du module Marketing
// (super admin). Chaque thème a un modèle prédéfini (objet + HTML), chargé
// dans l'éditeur et librement personnalisable avant l'envoi.
// Balises disponibles : {{prenom}}, {{entreprise}} — remplacées pour chaque
// destinataire au moment de l'envoi.
//
// Mise en page en tables + styles inline : c'est ce que les clients mail
// (Gmail, Outlook, mobile) affichent de façon fiable.

const SITE = "https://gestio.sn";
const BRAND = "#5E5CE6";
const BRAND_2 = "#8B5CF6";
const FONT = "'Plus Jakarta Sans','Segoe UI',Arial,sans-serif";

export const EMAIL_THEMES = [
  { key: "bienvenue", label: "Bienvenue (nouvel inscrit)" },
  { key: "prise_en_main", label: "Prise en main — 3 premières étapes" },
  { key: "relance_essai", label: "Relance essai (J-3)" },
  { key: "fin_essai", label: "Fin d'essai — dernier jour" },
  { key: "essai_expire", label: "Essai expiré — revenir" },
  { key: "nouveaute", label: "Nouveauté / Fonctionnalité" },
  { key: "promotion", label: "Promotion / Offre" },
  { key: "fete", label: "Offre fête (Tabaski, Korité, fin d'année…)" },
  { key: "newsletter", label: "Newsletter mensuelle" },
  { key: "reactivation", label: "Réactivation (compte inactif)" },
  { key: "renouvellement", label: "Rappel de renouvellement" },
  { key: "parrainage", label: "Parrainage / Affiliation" },
  { key: "temoignage", label: "Témoignage client" },
  { key: "satisfaction", label: "Enquête de satisfaction" },
  { key: "webinaire", label: "Invitation webinaire / formation" },
  { key: "maintenance", label: "Maintenance / Information service" },
];

// ── Briques de mise en page ────────────────────────────────────────────────

const button = (href, label) => `
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:24px 0 8px">
  <tr><td style="border-radius:14px;background:${BRAND};background-image:linear-gradient(135deg,${BRAND},${BRAND_2})">
    <a href="${href}" style="display:inline-block;padding:14px 28px;font-family:${FONT};font-size:15px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:14px">${label}</a>
  </td></tr>
</table>`;

const p = (text) => `<p style="margin:0 0 16px;font-size:15px;line-height:1.65;color:#334155">${text}</p>`;
const h = (text) => `<h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;font-weight:800;color:#0f172a">${text}</h1>`;
const h2 = (text) => `<h2 style="margin:28px 0 10px;font-size:16px;font-weight:700;color:#0f172a">${text}</h2>`;
const hello = p("Bonjour {{prenom}},");

// Liste à puces « cochées » (titre + description).
const checklist = (items) => `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 8px">
  ${items.map(([title, desc]) => `
  <tr>
    <td valign="top" width="32" style="padding:8px 0">
      <div style="width:24px;height:24px;border-radius:12px;background:#EEF0FF;color:${BRAND};font-size:13px;font-weight:800;text-align:center;line-height:24px">✓</div>
    </td>
    <td valign="top" style="padding:8px 0;font-size:14px;line-height:1.55;color:#334155">
      <strong style="color:#0f172a">${title}</strong>${desc ? `<br>${desc}` : ""}
    </td>
  </tr>`).join("")}
</table>`;

// Étapes numérotées.
const steps = (items) => `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0">
  ${items.map(([title, desc], i) => `
  <tr>
    <td valign="top" width="40" style="padding:10px 0">
      <div style="width:28px;height:28px;border-radius:14px;background:${BRAND};color:#ffffff;font-size:14px;font-weight:800;text-align:center;line-height:28px">${i + 1}</div>
    </td>
    <td valign="top" style="padding:10px 0;font-size:14px;line-height:1.55;color:#334155">
      <strong style="color:#0f172a">${title}</strong><br>${desc}
    </td>
  </tr>`).join("")}
</table>`;

// Encadré mis en avant (offre, code promo, info importante).
const highlight = (title, text) => `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:20px 0">
  <tr><td style="padding:20px 22px;border-radius:14px;background:#F5F3FF;border:1px solid #DDD6FE">
    <p style="margin:0 0 6px;font-size:16px;font-weight:800;color:${BRAND}">${title}</p>
    <p style="margin:0;font-size:14px;line-height:1.6;color:#334155">${text}</p>
  </td></tr>
</table>`;

// Citation (témoignage).
const quote = (text, author) => `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:20px 0">
  <tr><td style="padding:18px 22px;border-left:4px solid ${BRAND};background:#F8FAFC;border-radius:0 14px 14px 0">
    <p style="margin:0 0 10px;font-size:15px;line-height:1.65;font-style:italic;color:#1e293b">« ${text} »</p>
    <p style="margin:0;font-size:13px;font-weight:700;color:#64748b">— ${author}</p>
  </td></tr>
</table>`;

const signature = p(`À très vite,<br><strong>L'équipe Gestio</strong>`);

// Enveloppe commune : bandeau dégradé avec le logo texte, carte blanche, pied de page.
const wrap = (body, preheader = "") => `<div style="margin:0;padding:0;background:#F1F5F9">
<span style="display:none;max-height:0;overflow:hidden;opacity:0">${preheader}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#F1F5F9">
  <tr><td align="center" style="padding:32px 12px">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;font-family:${FONT}">
      <tr><td style="padding:28px 32px;border-radius:18px 18px 0 0;background:${BRAND};background-image:linear-gradient(135deg,${BRAND},${BRAND_2})">
        <p style="margin:0;font-size:24px;font-weight:800;letter-spacing:-0.5px;color:#ffffff">Gestio</p>
        <p style="margin:4px 0 0;font-size:13px;color:#E0E7FF">La gestion simple des entreprises africaines</p>
      </td></tr>
      <tr><td style="padding:32px;background:#ffffff;border-radius:0 0 18px 18px">
        ${body}
      </td></tr>
      <tr><td align="center" style="padding:24px 16px;font-size:12px;line-height:1.6;color:#94a3b8">
        Gestio — Saly Portudal, Sénégal · <a href="${SITE}" style="color:#94a3b8">gestio.sn</a><br>
        Vous recevez cet email car vous avez un compte Gestio pour {{entreprise}}.
      </td></tr>
    </table>
  </td></tr>
</table>
</div>`;

// ── Modèles ────────────────────────────────────────────────────────────────

export const EMAIL_PRESETS = {
  bienvenue: {
    name: "Bienvenue",
    subject: "Bienvenue sur Gestio, {{prenom}} 🎉",
    html: wrap(`
      ${h("Bienvenue sur Gestio !")}
      ${hello}
      ${p("Merci d'avoir choisi Gestio. Votre espace pour <strong>{{entreprise}}</strong> est prêt : vous pouvez dès maintenant centraliser vos clients, vos devis, vos factures et votre planning au même endroit.")}
      ${p("Votre période d'essai gratuite vous donne accès à tous les modules. Voici ce que vous pouvez faire tout de suite :")}
      ${checklist([
        ["Ajouter vos clients", "Créez vos fiches clients ou importez-les depuis Excel en quelques clics."],
        ["Envoyer votre premier devis", "Un devis professionnel à votre logo, prêt en moins de 2 minutes."],
        ["Suivre vos factures et paiements", "Sachez à tout moment qui vous doit quoi."],
        ["Organiser votre équipe", "Projets, tâches et planning partagés avec vos collaborateurs."],
      ])}
      ${button(`${SITE}/dashboard`, "Accéder à mon espace")}
      ${p("Une question ? Répondez simplement à cet email, notre équipe basée au Sénégal vous répond rapidement.")}
      ${signature}
    `, "Votre espace Gestio est prêt — voici comment bien démarrer."),
  },

  prise_en_main: {
    name: "Prise en main",
    subject: "{{prenom}}, 3 étapes pour bien démarrer avec Gestio",
    html: wrap(`
      ${h("Bien démarrer en 10 minutes")}
      ${hello}
      ${p("Les entreprises qui réussissent avec Gestio commencent toutes par ces 3 étapes simples :")}
      ${steps([
        ["Complétez votre profil entreprise", "Logo, coordonnées et NINEA apparaîtront automatiquement sur vos devis et factures."],
        ["Importez vos clients", "Téléchargez notre modèle Excel dans Paramètres → Base de données, remplissez-le et importez-le."],
        ["Créez votre premier devis", "Transformez-le ensuite en facture en un clic une fois accepté."],
      ])}
      ${button(`${SITE}/dashboard/parametres`, "Configurer mon entreprise")}
      ${signature}
    `, "Profil, clients, premier devis : tout se fait en 10 minutes."),
  },

  relance_essai: {
    name: "Relance essai (J-3)",
    subject: "{{prenom}}, plus que 3 jours d'essai sur Gestio",
    html: wrap(`
      ${h("Votre essai se termine bientôt")}
      ${hello}
      ${p("Votre période d'essai gratuite pour <strong>{{entreprise}}</strong> se termine dans <strong>3 jours</strong>. Pour continuer à utiliser Gestio sans interruption et garder toutes vos données, choisissez dès maintenant l'abonnement adapté à votre activité.")}
      ${checklist([
        ["Vos données sont conservées", "Clients, devis, factures : rien n'est perdu."],
        ["Paiement simple", "Wave, Orange Money ou carte bancaire."],
        ["Sans engagement", "Changez de formule à tout moment."],
      ])}
      ${button(`${SITE}/dashboard/abonnement`, "Choisir mon abonnement")}
      ${signature}
    `, "Gardez l'accès à toutes vos données en choisissant votre formule."),
  },

  fin_essai: {
    name: "Fin d'essai — dernier jour",
    subject: "Dernier jour d'essai pour {{entreprise}}",
    html: wrap(`
      ${h("C'est aujourd'hui le dernier jour")}
      ${hello}
      ${p("Votre essai gratuit de Gestio se termine <strong>aujourd'hui</strong>. Activez votre abonnement en 2 minutes pour continuer à gérer <strong>{{entreprise}}</strong> sans coupure.")}
      ${highlight("Ne perdez pas votre élan", "Tout ce que vous avez créé pendant l'essai reste disponible dès l'activation de votre abonnement.")}
      ${button(`${SITE}/dashboard/abonnement`, "Activer mon abonnement")}
      ${signature}
    `, "Activez votre abonnement pour continuer sans interruption."),
  },

  essai_expire: {
    name: "Essai expiré",
    subject: "{{prenom}}, vos données Gestio vous attendent",
    html: wrap(`
      ${h("Votre espace est en pause")}
      ${hello}
      ${p("Votre période d'essai est terminée, mais vos données pour <strong>{{entreprise}}</strong> sont toujours là. Il suffit d'activer un abonnement pour retrouver l'accès à votre espace, exactement là où vous l'avez laissé.")}
      ${p("Besoin de plus de temps pour vous décider ou d'une démonstration ? Répondez à cet email, nous serons ravis de vous accompagner.")}
      ${button(`${SITE}/dashboard/abonnement`, "Réactiver mon espace")}
      ${signature}
    `, "Réactivez votre espace et retrouvez toutes vos données."),
  },

  nouveaute: {
    name: "Nouveauté",
    subject: "Nouveau sur Gestio : [nom de la fonctionnalité]",
    html: wrap(`
      ${h("Du nouveau sur Gestio ✨")}
      ${hello}
      ${p("Nous venons de lancer <strong>[nom de la fonctionnalité]</strong> pour vous faire gagner encore plus de temps dans la gestion de <strong>{{entreprise}}</strong>.")}
      ${h2("Ce que ça change pour vous")}
      ${checklist([
        ["[Avantage 1]", "[Courte description]"],
        ["[Avantage 2]", "[Courte description]"],
        ["[Avantage 3]", "[Courte description]"],
      ])}
      ${p("Cette nouveauté est déjà disponible dans votre espace, sans rien installer.")}
      ${button(`${SITE}/dashboard`, "Découvrir la nouveauté")}
      ${signature}
    `, "Une nouvelle fonctionnalité est disponible dans votre espace."),
  },

  promotion: {
    name: "Promotion",
    subject: "-20 % sur votre abonnement Gestio, {{prenom}}",
    html: wrap(`
      ${h("Une offre spéciale pour {{entreprise}}")}
      ${hello}
      ${p("Pour une durée limitée, profitez d'une réduction sur votre abonnement Gestio et équipez votre entreprise des meilleurs outils de gestion à moindre coût.")}
      ${highlight("-20 % sur l'abonnement annuel", "Offre valable jusqu'au <strong>[date de fin]</strong>. Utilisez le code <strong>[CODE]</strong> au moment du paiement.")}
      ${button(`${SITE}/dashboard/abonnement`, "J'en profite")}
      ${p(`<span style="font-size:12px;color:#94a3b8">Offre non cumulable, valable une seule fois par entreprise.</span>`)}
      ${signature}
    `, "Offre limitée : réduction sur votre abonnement Gestio."),
  },

  fete: {
    name: "Offre fête",
    subject: "Bonne fête de [Tabaski] à toute l'équipe de {{entreprise}} 🎊",
    html: wrap(`
      ${h("Bonne fête de [Tabaski] !")}
      ${hello}
      ${p("Toute l'équipe Gestio vous souhaite, à vous et à vos proches, une excellente fête de <strong>[Tabaski]</strong>. Que cette période vous apporte joie, paix et prospérité.")}
      ${p("Pour l'occasion, nous avons préparé un petit cadeau pour <strong>{{entreprise}}</strong> :")}
      ${highlight("[1 mois offert]", "Pour tout abonnement souscrit avant le <strong>[date]</strong>.")}
      ${button(`${SITE}/dashboard/abonnement`, "Profiter de l'offre")}
      ${p("Dewenati !")}
      ${signature}
    `, "Nos meilleurs vœux et une offre spéciale pour l'occasion."),
  },

  newsletter: {
    name: "Newsletter",
    subject: "Les actualités Gestio de [mois]",
    html: wrap(`
      ${h("Les actualités du mois")}
      ${hello}
      ${p("Voici ce qui s'est passé sur Gestio ce mois-ci, et quelques conseils pour mieux gérer <strong>{{entreprise}}</strong>.")}
      ${h2("🚀 Nouveautés")}
      ${p("[Résumé des nouvelles fonctionnalités ou améliorations.]")}
      ${h2("💡 Le conseil du mois")}
      ${p("[Exemple : relancez vos factures impayées à J+7 — le module Factures vous indique en un coup d'œil les retards de paiement.]")}
      ${h2("📅 À venir")}
      ${p("[Événement, formation ou fonctionnalité prévue le mois prochain.]")}
      ${button(`${SITE}/dashboard`, "Accéder à mon espace")}
      ${signature}
    `, "Nouveautés, conseil du mois et prochains rendez-vous."),
  },

  reactivation: {
    name: "Réactivation",
    subject: "{{prenom}}, ça fait longtemps ! Tout va bien ?",
    html: wrap(`
      ${h("Vous nous manquez 👋")}
      ${hello}
      ${p("Nous avons remarqué que vous ne vous êtes pas connecté à Gestio depuis un moment. Votre espace <strong>{{entreprise}}</strong> vous attend, avec toutes vos données.")}
      ${p("Depuis votre dernière visite, nous avons ajouté :")}
      ${checklist([
        ["Import Excel", "Importez clients, projets, tâches et comptabilité depuis nos modèles."],
        ["Module Marketing", "Envoyez des emails à vos clients directement depuis Gestio."],
        ["[Autre nouveauté]", "[Courte description]"],
      ])}
      ${p("Quelque chose vous a bloqué ? Répondez à cet email, nous vous aidons personnellement.")}
      ${button(`${SITE}/login`, "Me reconnecter")}
      ${signature}
    `, "Votre espace vous attend — découvrez ce qui a changé."),
  },

  renouvellement: {
    name: "Rappel de renouvellement",
    subject: "Votre abonnement Gestio arrive à échéance",
    html: wrap(`
      ${h("Pensez à renouveler votre abonnement")}
      ${hello}
      ${p("L'abonnement Gestio de <strong>{{entreprise}}</strong> arrive bientôt à échéance. Renouvelez-le dès maintenant pour éviter toute interruption de service pour vous et votre équipe.")}
      ${highlight("Astuce", "Optez pour la formule annuelle et économisez par rapport au paiement mensuel.")}
      ${button(`${SITE}/dashboard/abonnement`, "Renouveler mon abonnement")}
      ${signature}
    `, "Renouvelez votre abonnement pour éviter toute interruption."),
  },

  parrainage: {
    name: "Parrainage / Affiliation",
    subject: "{{prenom}}, gagnez des commissions en recommandant Gestio",
    html: wrap(`
      ${h("Recommandez Gestio, soyez récompensé")}
      ${hello}
      ${p("Vous connaissez d'autres entrepreneurs qui perdent du temps avec leurs factures et leur gestion ? Recommandez-leur Gestio grâce à votre lien personnel et touchez une <strong>commission sur chaque abonnement</strong> payé par vos filleuls.")}
      ${steps([
        ["Récupérez votre lien", "Il est disponible dans votre espace, rubrique Affiliation."],
        ["Partagez-le", "WhatsApp, réseaux sociaux, email… comme vous voulez."],
        ["Touchez vos commissions", "Suivez vos inscrits et vos gains en temps réel, puis demandez votre retrait."],
      ])}
      ${button(`${SITE}/dashboard/affiliation`, "Obtenir mon lien")}
      ${signature}
    `, "Partagez votre lien et touchez une commission sur chaque abonnement."),
  },

  temoignage: {
    name: "Témoignage client",
    subject: "Comment [Entreprise] gagne 5 heures par semaine avec Gestio",
    html: wrap(`
      ${h("Ils gèrent mieux avec Gestio")}
      ${hello}
      ${p("Découvrez comment <strong>[Nom de l'entreprise]</strong>, [activité] basée à [ville], a simplifié sa gestion grâce à Gestio.")}
      ${quote("[Avant, nous faisions nos devis sur Word et nos relances à la main. Aujourd'hui tout est centralisé et nous savons exactement où nous en sommes.]", "[Prénom Nom], [fonction]")}
      ${h2("Les résultats")}
      ${checklist([
        ["[5 h gagnées par semaine]", "sur l'administratif"],
        ["[Paiements plus rapides]", "grâce au suivi des factures"],
        ["[Équipe mieux organisée]", "avec le planning partagé"],
      ])}
      ${p("Vous aussi, tirez le meilleur de Gestio pour <strong>{{entreprise}}</strong>.")}
      ${button(`${SITE}/dashboard`, "Accéder à mon espace")}
      ${signature}
    `, "Retour d'expérience d'une entreprise qui utilise Gestio."),
  },

  satisfaction: {
    name: "Enquête de satisfaction",
    subject: "{{prenom}}, votre avis compte (2 minutes)",
    html: wrap(`
      ${h("Aidez-nous à améliorer Gestio")}
      ${hello}
      ${p("Vous utilisez Gestio pour <strong>{{entreprise}}</strong> et votre avis nous est précieux. Pouvez-vous nous accorder <strong>2 minutes</strong> pour répondre à quelques questions ?")}
      ${p("Vos réponses nous aident à choisir les prochaines fonctionnalités et à mieux vous servir.")}
      ${button("[lien du questionnaire]", "Donner mon avis")}
      ${p("Merci beaucoup pour votre confiance !")}
      ${signature}
    `, "2 minutes pour nous dire ce que vous pensez de Gestio."),
  },

  webinaire: {
    name: "Invitation webinaire",
    subject: "Invitation : [titre de la formation] — [date]",
    html: wrap(`
      ${h("Vous êtes invité !")}
      ${hello}
      ${p("Rejoignez notre prochaine session en ligne gratuite pour maîtriser Gestio et gagner du temps dans la gestion de <strong>{{entreprise}}</strong>.")}
      ${highlight("[Titre de la formation]", "📅 <strong>[Date]</strong> à <strong>[heure]</strong> (heure de Dakar)<br>⏱ 45 minutes · 💻 En ligne · Gratuit")}
      ${h2("Au programme")}
      ${checklist([
        ["[Point 1]", ""],
        ["[Point 2]", ""],
        ["Questions / réponses en direct", ""],
      ])}
      ${button("[lien d'inscription]", "Je m'inscris")}
      ${signature}
    `, "Session en ligne gratuite pour maîtriser Gestio."),
  },

  maintenance: {
    name: "Maintenance / Information",
    subject: "Information : maintenance prévue le [date]",
    html: wrap(`
      ${h("Maintenance programmée")}
      ${hello}
      ${p("Afin d'améliorer la performance et la sécurité de Gestio, une opération de maintenance est prévue :")}
      ${highlight("[Date] de [heure début] à [heure fin]", "Pendant ce créneau, l'accès à Gestio pourra être momentanément indisponible. Vos données restent en sécurité.")}
      ${p("Nous vous remercions de votre compréhension et restons disponibles pour toute question.")}
      ${signature}
    `, "Une courte interruption de service est prévue."),
  },
};
