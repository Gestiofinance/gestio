# Import de données Excel — correspondance modèles ↔ base

Document de l'étape 1 (analyse). La définition exécutable des colonnes est dans
`src/lib/import/schemas.js` ; ce fichier en explique les choix.

## Sources analysées

- Schéma : `supabase/schema.sql` et les migrations `supabase/*.sql` (notamment
  `update-client-status.sql`, `add-client-followup.sql`, `add-revenues.sql`,
  `add-subscriptions.sql`, `fix-rls-recursion*.sql`).
- La base en ligne n'a pas pu être interrogée directement (pas de clé `service_role`
  dans `.env.local`). Le schéma ci-dessous suppose que toutes les migrations du dossier
  `supabase/` ont été appliquées.
- Code : pages `src/app/(dashboard)/dashboard/{clients,projets,taches,planning,comptabilite}`,
  `src/lib/supabase/*`, `src/app/api/subscription/data/route.js`, `src/app/(admin)/layout.js`.

## Éléments transverses

| Besoin | Ce qui existe |
|---|---|
| Rattachement à l'organisation | colonne `organization_id UUID NOT NULL` sur chaque table métier, RLS `organization_id = get_user_org_id()` |
| Organisation courante côté serveur | `supabase.auth.getUser()` (client serveur `@/lib/supabase/server`) puis `profiles.organization_id` de l'utilisateur |
| Rôles | `profiles.role` ∈ `proprietaire`, `administrateur`, `comptable`, `collaborateur`, `lecture_seule` |
| Membres d'équipe | table `profiles` (`id`, `organization_id`, `email`, `full_name`, `role`). La table `personnel` (annuaire sans e-mail) n'est pas utilisée pour l'import. |
| Administrateur plateforme | **existe déjà** : `auth.users.app_metadata.is_super_admin` (lu dans le JWT, utilisé par `/admin` et `/api/admin/*`) + `profiles.is_super_admin`. Aucun `is_platform_admin` ajouté. |
| Propriétaire d'une organisation | `profiles` avec `role = 'proprietaire'` (pas de colonne `owner_id` sur `organizations`) |

## Clients → table `clients`

| Colonne du modèle | Champ | Type | Notes |
|---|---|---|---|
| Nom du contact * | `contact_name` | texte | `NOT NULL` en base |
| Entreprise | `company_name` | texte | sert aussi à retrouver le client depuis les autres imports |
| Type | `type` | liste | Entreprise→`entreprise`, Particulier→`particulier` ; vide → `entreprise` |
| E-mail | `email` | email | minuscules ; clé de dédoublonnage |
| Téléphone | `phone` | téléphone | normalisé `+221…` ; clé de dédoublonnage |
| Adresse | `address` | texte | |
| Ville | `city` | texte | |
| Pays | `country` | texte | vide → défaut base `Sénégal` |
| NINEA | `ninea` | texte | clé de dédoublonnage (comparée sans espaces ni casse) |
| RCCM | `rccm` | texte | |
| Statut | `status` | liste | Client→`client`, Prospect→`prospect`, Non converti→`non_converti` (CHECK de `update-client-status.sql`) ; vide → `prospect` |
| Prochaine relance | `next_followup_date` | date | |
| Notes | `notes` | texte | |

Colonnes de la base absentes du modèle : `tags` (défaut `{}`), `interested_product_id`
(laissé vide : nécessiterait le catalogue).

## Projets → table `projects`

| Colonne | Champ | Type | Notes |
|---|---|---|---|
| Nom du projet * | `name` | texte | `NOT NULL` |
| Client | → `client_id` | texte (lien) | recherché par `company_name` puis `contact_name`, sans casse ni espaces superflus |
| Description | `description` | texte | |
| Statut | `status` | liste | À démarrer/En cours/En pause/Terminé/Annulé → `a_demarrer`/`en_cours`/`en_pause`/`termine`/`annule` ; vide → `a_demarrer` |
| Date de début | `start_date` | date | |
| Date d'échéance | `due_date` | date | |
| Budget | `budget` | montant | |

Absent du modèle : `budget_consumed` (défaut 0).

## Tâches → table `tasks`

| Colonne | Champ | Type | Notes |
|---|---|---|---|
| Titre * | `title` | texte | `NOT NULL` |
| Projet | → `project_id` | texte (lien) | recherché par `projects.name` |
| Assigné à (e-mail) | → `assigned_to` | email (lien) | recherché dans `profiles.email` de l'organisation |
| Description | `description` | texte | |
| Statut | `status` | liste | À faire/En cours/En révision/Terminé ; vide → `a_faire` |
| Priorité | `priority` | liste | Basse/Moyenne/Haute/Urgente ; vide → `moyenne` |
| Date d'échéance | `due_date` | date | |

## Planning → nouvelle table `events`

**Décision :** il n'existe aucune table d'événements. Le Planning actuel n'affiche que des
données dérivées (échéances de tâches, factures, projets, relances clients) et son bouton
« Ajouter au planning » crée une tâche. Les rendez-vous importés (heure, lieu, client,
participants) ne rentrent pas dans `tasks` ; la solution la plus simple et sans perte est
une table `events` (migration `supabase/add-imports.sql`), affichée dans le calendrier du
Planning.

| Colonne | Champ | Type | Notes |
|---|---|---|---|
| Titre * | `title` | texte | `NOT NULL` |
| Date * | `event_date` | date | `NOT NULL` |
| Heure de début | `start_time` | heure | `TIME` |
| Heure de fin | `end_time` | heure | `TIME` |
| Type | `event_type` | liste | Rendez-vous/Réunion/Appel/Événement/Autre → `rendez_vous`/`reunion`/`appel`/`evenement`/`autre` ; vide → `rendez_vous` |
| Lieu | `location` | texte | |
| Client | → `client_id` | texte (lien) | comme pour les projets |
| Participants (e-mails) | → `participant_ids UUID[]` | e-mails séparés par `;` | chaque e-mail recherché dans `profiles` ; inconnus ignorés avec avertissement |
| Description | `description` | texte | |

## Comptabilité → tables `revenues` et `expenses`

Un seul modèle, la colonne **Type** décide de la table de destination.

| Colonne | Recette (`revenues`) | Dépense (`expenses`) | Notes |
|---|---|---|---|
| Type * | — | — | Recette / Dépense |
| Date * | `revenue_date` | `expense_date` | |
| Montant * | `amount` | `amount` | `NOT NULL` dans les deux tables |
| Description * | `description` | `description` | rendue obligatoire car `revenues.description` est `NOT NULL` |
| Catégorie (dépenses) | ignorée | `category` | catégories de la page Comptabilité ; vide → `autre` (`NOT NULL` en base) |
| Mode de paiement | `payment_method` | `payment_method` | valeurs de la page Comptabilité ; vide → défaut base (`virement` / `especes`) |
| Client / Fournisseur | `client_name` | `supplier` | **Décision :** ces colonnes sont du texte libre en base (pas de clé étrangère) ; la valeur est copiée telle quelle, sans recherche ni avertissement |
| Référence | `reference` | ignorée | `expenses` n'a pas de colonne référence |
| TVA (montant) | ignorée | `tax_amount` | |

Absent du modèle : `expenses.receipt_url` (justificatif, non importable depuis Excel).
Le type `pourcentage` est géré par le parseur mais aucune colonne des modèles ne l'utilise
(la TVA des dépenses est stockée en montant).

## Ajouts en base (migration `supabase/add-imports.sql`)

- `import_jobs` (historique, correspondance de colonnes, compteurs, erreurs).
- `import_job_id UUID NULL` sur `clients`, `projects`, `tasks`, `events`, `revenues`,
  `expenses` : seules les lignes **créées** par un import le portent (les clients mis à jour
  ne le reçoivent pas), ce qui permet d'annuler un import sans toucher aux données existantes.
- `events` (voir Planning).
- Fonction `get_user_role()` (plpgsql, `SECURITY DEFINER`) pour les policies, sur le modèle de
  `get_user_org_id()` afin d'éviter la récursion RLS déjà rencontrée.

## Principe de l'import

L'utilisateur télécharge le modèle du module, le remplit dans l'onglet « Données » sans
modifier les titres de colonnes, puis l'importe. Les colonnes sont reconnues d'après ces
titres (sans tenir compte des majuscules, accents, espaces ni « * »). Il n'y a ni
reconnaissance par IA ni écran d'association manuelle : si une colonne obligatoire est
introuvable, l'import est refusé avec un message invitant à utiliser le modèle.

## Décisions récapitulées

1. **Modèles Excel absents** de `public/templates/` : ils sont générés depuis `schemas.js` par
   `scripts/generate_import_templates.py` (onglets Instructions / Données / Listes masqué,
   listes déroulantes, 2 lignes « Exemple – … »). Si vous avez vos propres modèles, gardez
   les mêmes en-têtes ou adaptez `schemas.js`.
2. **Lignes d'exemple** : reconnues si elles sont parmi les 2 premières lignes de données et
   qu'une cellule commence par « Exemple ».
3. **Planning** : nouvelle table `events` (voir plus haut).
4. **Comptabilité** : un fichier, deux tables, tiers stocké en texte.
5. **Listes vides** : valeur par défaut de la base (statuts, priorité, type…).
6. **Doublons clients** : même e-mail, téléphone ou NINEA → mise à jour des seuls champs
   renseignés dans le fichier (une cellule vide n'efface rien). Un doublon à l'intérieur du
   même fichier est ignoré avec la raison « doublon de la ligne N ».
7. **Annulation** : supprime les lignes portant `import_job_id`. Attention : supprimer un projet
   importé supprime aussi ses tâches (`ON DELETE CASCADE` existant) ; le message de
   confirmation le précise.
8. **Sécurité** : l'import d'une entreprise par elle-même passe par la session de l'utilisateur
   (RLS active) ; seul l'import par l'équipe Gestio utilise la clé `service_role`, après
   vérification de `is_super_admin`, avec l'`organization_id` choisi forcé sur chaque ligne.
