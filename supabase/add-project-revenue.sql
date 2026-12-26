-- Projets : acompte reçu (facultatif) + budget compté dans le chiffre d'affaires.
-- À exécuter une seule fois dans le SQL Editor de Supabase.
--
-- Le tableau de bord et la Comptabilité calculent les recettes à partir des
-- paiements de factures et de la table `revenues`. Pour qu'un projet « En cours »
-- ou « Terminé » compte dans le chiffre d'affaires, son budget est recopié
-- automatiquement dans `revenues` (une ligne par projet, liée par project_id),
-- datée de la date de début du projet. Un trigger la tient à jour : modifier le
-- budget, la date ou le statut du projet met à jour la recette ; repasser le
-- projet « À démarrer », « En pause » ou « Annulé » la retire ; supprimer le
-- projet la supprime.

-- 1. Acompte
ALTER TABLE projects ADD COLUMN IF NOT EXISTS deposit_amount NUMERIC(12,2);
ALTER TABLE projects ADD COLUMN IF NOT EXISTS deposit_date DATE;

-- 2. Compter le budget dans le CA (case à cocher dans le formulaire projet).
--    Les projets EXISTANTS sont à FALSE pour ne pas compter deux fois un chiffre
--    déjà saisi ou importé dans la Comptabilité : cochez la case sur ceux à
--    inclure. Les nouveaux projets sont à TRUE par défaut.
ALTER TABLE projects ADD COLUMN IF NOT EXISTS revenue_sync BOOLEAN;
UPDATE projects SET revenue_sync = FALSE WHERE revenue_sync IS NULL;
ALTER TABLE projects ALTER COLUMN revenue_sync SET DEFAULT TRUE;
ALTER TABLE projects ALTER COLUMN revenue_sync SET NOT NULL;

-- 3. Lien recette → projet
ALTER TABLE revenues ADD COLUMN IF NOT EXISTS project_id UUID REFERENCES projects(id) ON DELETE CASCADE;
CREATE UNIQUE INDEX IF NOT EXISTS idx_revenues_project ON revenues(project_id);

-- 4. Synchronisation
CREATE OR REPLACE FUNCTION sync_project_revenue()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_client TEXT;
BEGIN
  IF NEW.revenue_sync AND NEW.status IN ('en_cours', 'termine') AND COALESCE(NEW.budget, 0) > 0 THEN
    SELECT COALESCE(NULLIF(company_name, ''), contact_name) INTO v_client
      FROM clients WHERE id = NEW.client_id;

    INSERT INTO revenues (organization_id, project_id, description, amount, revenue_date, payment_method, client_name)
    VALUES (NEW.organization_id, NEW.id, 'Projet : ' || NEW.name, NEW.budget,
            COALESCE(NEW.start_date, NEW.created_at::date, CURRENT_DATE), 'projet', v_client)
    ON CONFLICT (project_id) DO UPDATE SET
      description  = EXCLUDED.description,
      amount       = EXCLUDED.amount,
      revenue_date = EXCLUDED.revenue_date,
      client_name  = EXCLUDED.client_name;
  ELSE
    DELETE FROM revenues WHERE project_id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS projects_sync_revenue ON projects;
CREATE TRIGGER projects_sync_revenue
  AFTER INSERT OR UPDATE OF status, budget, start_date, name, client_id, revenue_sync ON projects
  FOR EACH ROW EXECUTE FUNCTION sync_project_revenue();
