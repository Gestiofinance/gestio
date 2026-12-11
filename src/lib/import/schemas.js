// Définition des colonnes importables pour chaque module.
// Source unique de vérité : utilisée par la lecture/validation (parse.js),
// l'import serveur, l'écran « Associer les colonnes », la reconnaissance IA
// et le script qui génère les modèles Excel (scripts/generate-import-templates.mjs).
//
// type : texte | email | telephone | date | heure | montant | pourcentage | liste
// options (listes) : { label: valeur affichée dans le modèle, value: valeur stockée, aliases: autres saisies acceptées }
// aliases (colonnes) : autres en-têtes reconnus automatiquement (comparés sans
// majuscules, accents, espaces ni « * »).

const PAYMENT_METHODS = [
  { label: "Virement", value: "virement", aliases: ["virement bancaire", "banque"] },
  { label: "Espèces", value: "especes", aliases: ["cash", "liquide"] },
  { label: "Wave", value: "wave" },
  { label: "Orange Money", value: "orange_money", aliases: ["om"] },
  { label: "Free Money", value: "free_money" },
  { label: "Carte bancaire", value: "carte_bancaire", aliases: ["carte", "cb"] },
  { label: "Chèque", value: "cheque" },
  { label: "Bictorys", value: "bictorys" },
  { label: "Autre", value: "autre" },
];

const EXPENSE_CATEGORIES = [
  { label: "Loyer", value: "loyer" },
  { label: "Salaires", value: "salaires", aliases: ["salaire", "paie"] },
  { label: "Fournitures", value: "fournitures" },
  { label: "Transport", value: "transport", aliases: ["carburant"] },
  { label: "Télécom & Internet", value: "telecom", aliases: ["telecom", "internet", "telephone"] },
  { label: "Marketing", value: "marketing", aliases: ["publicite", "pub"] },
  { label: "Services professionnels", value: "services", aliases: ["services", "prestations"] },
  { label: "Impôts & taxes", value: "impots", aliases: ["impots", "taxes", "impot"] },
  { label: "Équipement", value: "equipement", aliases: ["materiel"] },
  { label: "Autre", value: "autre" },
];

export const IMPORT_MODULES = {
  clients: {
    key: "clients",
    label: "Clients",
    tables: ["clients"],
    templateFile: "Gestio_Modele_Clients.xlsx",
    description: "Vos clients et prospects : contacts, coordonnées, NINEA, statut.",
    columns: [
      { label: "Nom du contact", field: "contact_name", required: true, type: "texte", aliases: ["contact", "nom", "nom complet", "client", "nom du client", "interlocuteur"] },
      { label: "Entreprise", field: "company_name", required: false, type: "texte", aliases: ["societe", "raison sociale", "nom de l'entreprise", "company"] },
      { label: "Type", field: "type", required: false, type: "liste", default: "entreprise", aliases: ["type de client"],
        options: [{ label: "Entreprise", value: "entreprise", aliases: ["societe", "pro"] }, { label: "Particulier", value: "particulier", aliases: ["individu", "personne"] }] },
      { label: "E-mail", field: "email", required: false, type: "email", aliases: ["email", "mail", "courriel", "adresse email", "adresse e-mail"] },
      { label: "Téléphone", field: "phone", required: false, type: "telephone", aliases: ["tel", "telephone", "portable", "mobile", "numero", "whatsapp"] },
      { label: "Adresse", field: "address", required: false, type: "texte", aliases: ["adresse postale", "quartier"] },
      { label: "Ville", field: "city", required: false, type: "texte", aliases: ["localite", "commune"] },
      { label: "Pays", field: "country", required: false, type: "texte" },
      { label: "NINEA", field: "ninea", required: false, type: "texte", aliases: ["numero ninea", "identifiant fiscal"] },
      { label: "RCCM", field: "rccm", required: false, type: "texte", aliases: ["registre de commerce"] },
      { label: "Statut", field: "status", required: false, type: "liste", default: "prospect",
        options: [{ label: "Client", value: "client", aliases: ["actif"] }, { label: "Prospect", value: "prospect" }, { label: "Non converti", value: "non_converti", aliases: ["inactif", "perdu"] }] },
      { label: "Prochaine relance", field: "next_followup_date", required: false, type: "date", aliases: ["date de relance", "relance"] },
      { label: "Notes", field: "notes", required: false, type: "texte", aliases: ["commentaire", "commentaires", "remarques", "observations"] },
    ],
    examples: [
      { contact_name: "Exemple – Awa Ndiaye", company_name: "Ndiaye Distribution SARL", type: "Entreprise", email: "awa@ndiaye-distribution.sn", phone: "77 123 45 67", address: "Rue 10, Point E", city: "Dakar", country: "Sénégal", ninea: "005123456", rccm: "SN-DKR-2021-B-1234", status: "Client", next_followup_date: "15/01/2026", notes: "Commande mensuelle" },
      { contact_name: "Exemple – Moussa Fall", company_name: "", type: "Particulier", email: "moussa.fall@gmail.com", phone: "+221 76 987 65 43", address: "", city: "Saly", country: "Sénégal", ninea: "", rccm: "", status: "Prospect", next_followup_date: "", notes: "" },
    ],
  },

  projets: {
    key: "projets",
    label: "Projets",
    tables: ["projects"],
    templateFile: "Gestio_Modele_Projets.xlsx",
    description: "Vos projets en cours ou terminés, rattachés à vos clients.",
    columns: [
      { label: "Nom du projet", field: "name", required: true, type: "texte", aliases: ["projet", "nom", "intitule", "titre"] },
      { label: "Client", field: "client_name", required: false, type: "texte", link: "client", aliases: ["nom du client", "entreprise", "societe"] },
      { label: "Description", field: "description", required: false, type: "texte", aliases: ["details"] },
      { label: "Statut", field: "status", required: false, type: "liste", default: "a_demarrer",
        options: [
          { label: "À démarrer", value: "a_demarrer", aliases: ["a faire", "nouveau", "pas commence"] },
          { label: "En cours", value: "en_cours" },
          { label: "En pause", value: "en_pause", aliases: ["suspendu"] },
          { label: "Terminé", value: "termine", aliases: ["fini", "livre", "cloture"] },
          { label: "Annulé", value: "annule" },
        ] },
      { label: "Date de début", field: "start_date", required: false, type: "date", aliases: ["debut", "date debut", "demarrage"] },
      { label: "Date d'échéance", field: "due_date", required: false, type: "date", aliases: ["echeance", "date de fin", "fin", "deadline", "date limite"] },
      { label: "Budget", field: "budget", required: false, type: "montant", aliases: ["budget fcfa", "montant", "budget (fcfa)"] },
    ],
    examples: [
      { name: "Exemple – Site web vitrine", client_name: "Ndiaye Distribution SARL", description: "Création du site + hébergement", status: "En cours", start_date: "01/12/2025", due_date: "31/01/2026", budget: "1 500 000 FCFA" },
      { name: "Exemple – Audit comptable", client_name: "Moussa Fall", description: "", status: "À démarrer", start_date: "", due_date: "28/02/2026", budget: "350000" },
    ],
  },

  taches: {
    key: "taches",
    label: "Tâches",
    tables: ["tasks"],
    templateFile: "Gestio_Modele_Taches.xlsx",
    description: "Les tâches de vos projets, avec le membre de l'équipe assigné.",
    columns: [
      { label: "Titre", field: "title", required: true, type: "texte", aliases: ["tache", "nom", "intitule", "libelle"] },
      { label: "Projet", field: "project_name", required: false, type: "texte", link: "project", aliases: ["nom du projet"] },
      { label: "Assigné à (e-mail)", field: "assignee_email", required: false, type: "email", link: "member", aliases: ["assigne a", "assigne", "responsable", "email du responsable", "membre"] },
      { label: "Description", field: "description", required: false, type: "texte", aliases: ["details"] },
      { label: "Statut", field: "status", required: false, type: "liste", default: "a_faire",
        options: [
          { label: "À faire", value: "a_faire", aliases: ["nouveau", "todo"] },
          { label: "En cours", value: "en_cours" },
          { label: "En révision", value: "en_revision", aliases: ["a valider", "revision"] },
          { label: "Terminé", value: "termine", aliases: ["fait", "fini", "done"] },
        ] },
      { label: "Priorité", field: "priority", required: false, type: "liste", default: "moyenne",
        options: [
          { label: "Basse", value: "basse", aliases: ["faible"] },
          { label: "Moyenne", value: "moyenne", aliases: ["normale"] },
          { label: "Haute", value: "haute", aliases: ["elevee", "importante"] },
          { label: "Urgente", value: "urgente", aliases: ["urgent"] },
        ] },
      { label: "Date d'échéance", field: "due_date", required: false, type: "date", aliases: ["echeance", "date limite", "deadline", "pour le"] },
    ],
    examples: [
      { title: "Exemple – Maquette page d'accueil", project_name: "Exemple – Site web vitrine", assignee_email: "fatou@monentreprise.sn", description: "Version mobile incluse", status: "En cours", priority: "Haute", due_date: "20/12/2025" },
      { title: "Exemple – Relancer le client", project_name: "", assignee_email: "", description: "", status: "À faire", priority: "Moyenne", due_date: "" },
    ],
  },

  planning: {
    key: "planning",
    label: "Planning",
    tables: ["events"],
    templateFile: "Gestio_Modele_Planning.xlsx",
    description: "Vos rendez-vous, réunions et événements à venir.",
    columns: [
      { label: "Titre", field: "title", required: true, type: "texte", aliases: ["evenement", "objet", "intitule", "rendez-vous", "rdv"] },
      { label: "Date", field: "event_date", required: true, type: "date", aliases: ["jour", "date du rendez-vous"] },
      { label: "Heure de début", field: "start_time", required: false, type: "heure", aliases: ["heure", "debut", "heure debut"] },
      { label: "Heure de fin", field: "end_time", required: false, type: "heure", aliases: ["fin", "heure fin"] },
      { label: "Type", field: "event_type", required: false, type: "liste", default: "rendez_vous",
        options: [
          { label: "Rendez-vous", value: "rendez_vous", aliases: ["rdv"] },
          { label: "Réunion", value: "reunion" },
          { label: "Appel", value: "appel", aliases: ["telephone", "call"] },
          { label: "Événement", value: "evenement" },
          { label: "Autre", value: "autre" },
        ] },
      { label: "Lieu", field: "location", required: false, type: "texte", aliases: ["adresse", "endroit"] },
      { label: "Client", field: "client_name", required: false, type: "texte", link: "client", aliases: ["nom du client"] },
      { label: "Participants (e-mails)", field: "participant_emails", required: false, type: "texte", link: "members", aliases: ["participants", "invites"] },
      { label: "Description", field: "description", required: false, type: "texte", aliases: ["notes", "details"] },
    ],
    examples: [
      { title: "Exemple – Réunion de lancement", event_date: "05/01/2026", start_time: "09:30", end_time: "11:00", event_type: "Réunion", location: "Bureaux client, Dakar", client_name: "Ndiaye Distribution SARL", participant_emails: "fatou@monentreprise.sn; ibrahima@monentreprise.sn", description: "" },
      { title: "Exemple – Appel de suivi", event_date: "12/01/2026", start_time: "15:00", end_time: "", event_type: "Appel", location: "", client_name: "", participant_emails: "", description: "" },
    ],
  },

  comptabilite: {
    key: "comptabilite",
    label: "Comptabilité",
    tables: ["revenues", "expenses"],
    templateFile: "Gestio_Modele_Comptabilite.xlsx",
    description: "Vos recettes et dépenses (hors factures Gestio).",
    columns: [
      { label: "Type", field: "entry_type", required: true, type: "liste", aliases: ["nature", "sens", "recette/depense"],
        options: [
          { label: "Recette", value: "recette", aliases: ["entree", "revenu", "encaissement", "credit"] },
          { label: "Dépense", value: "depense", aliases: ["sortie", "charge", "decaissement", "debit", "achat"] },
        ] },
      { label: "Date", field: "entry_date", required: true, type: "date", aliases: ["date operation", "date de paiement"] },
      { label: "Montant", field: "amount", required: true, type: "montant", aliases: ["montant fcfa", "montant (fcfa)", "somme", "total", "montant ttc"] },
      { label: "Description", field: "description", required: true, type: "texte", aliases: ["libelle", "objet", "details"] },
      { label: "Catégorie (dépenses)", field: "category", required: false, type: "liste", default: "autre", aliases: ["categorie", "poste"], options: EXPENSE_CATEGORIES },
      { label: "Mode de paiement", field: "payment_method", required: false, type: "liste", aliases: ["mode", "moyen de paiement", "paiement"], options: PAYMENT_METHODS },
      { label: "Client / Fournisseur", field: "counterparty", required: false, type: "texte", aliases: ["client", "fournisseur", "tiers", "beneficiaire"] },
      { label: "Référence", field: "reference", required: false, type: "texte", aliases: ["ref", "numero de piece", "piece"] },
      { label: "TVA (montant)", field: "tax_amount", required: false, type: "montant", aliases: ["tva", "montant tva"] },
    ],
    examples: [
      { entry_type: "Recette", entry_date: "02/12/2025", amount: "250 000", description: "Exemple – Prestation conseil", category: "", payment_method: "Wave", counterparty: "Ndiaye Distribution SARL", reference: "REC-001", tax_amount: "" },
      { entry_type: "Dépense", entry_date: "05/12/2025", amount: "150.000 F", description: "Exemple – Loyer décembre", category: "Loyer", payment_method: "Virement", counterparty: "SCI Les Almadies", reference: "", tax_amount: "" },
    ],
  },
};

export const MODULE_ORDER = ["clients", "projets", "taches", "planning", "comptabilite"];

export function getModule(key) {
  return IMPORT_MODULES[key] || null;
}

export function getFieldDef(moduleKey, field) {
  return IMPORT_MODULES[moduleKey]?.columns.find((c) => c.field === field) || null;
}
