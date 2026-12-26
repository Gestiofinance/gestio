-- Factures générées depuis un projet. À exécuter APRÈS add-project-revenue.sql,
-- une seule fois, dans le SQL Editor de Supabase.
--
-- Règle de chiffre d'affaires (pas de double comptage) :
--   • projet SANS facture  → son budget compte dans les recettes (voir
--     add-project-revenue.sql) ;
--   • projet AVEC au moins une facture → la recette « Projet : … » est retirée
--     et le CA du projet provient des paiements de ses factures (acompte, solde).

ALTER TABLE invoices ADD COLUMN IF NOT EXISTS project_id UUID REFERENCES projects(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_invoices_project ON invoices(project_id) WHERE project_id IS NOT NULL;

-- Recalcule la recette liée à un projet.
CREATE OR REPLACE FUNCTION refresh_project_revenue(p_project UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  p projects%ROWTYPE;
  v_client TEXT;
BEGIN
  IF p_project IS NULL THEN RETURN; END IF;
  SELECT * INTO p FROM projects WHERE id = p_project;

  IF FOUND
     AND p.revenue_sync
     AND p.status IN ('en_cours', 'termine')
     AND COALESCE(p.budget, 0) > 0
     AND NOT EXISTS (SELECT 1 FROM invoices WHERE project_id = p.id) THEN
    SELECT COALESCE(NULLIF(company_name, ''), contact_name) INTO v_client
      FROM clients WHERE id = p.client_id;

    INSERT INTO revenues (organization_id, project_id, description, amount, revenue_date, payment_method, client_name)
    VALUES (p.organization_id, p.id, 'Projet : ' || p.name, p.budget,
            COALESCE(p.start_date, p.created_at::date, CURRENT_DATE), 'projet', v_client)
    ON CONFLICT (project_id) DO UPDATE SET
      description  = EXCLUDED.description,
      amount       = EXCLUDED.amount,
      revenue_date = EXCLUDED.revenue_date,
      client_name  = EXCLUDED.client_name;
  ELSE
    DELETE FROM revenues WHERE project_id = p_project;
  END IF;
END;
$$;

-- Le trigger des projets délègue désormais à refresh_project_revenue().
CREATE OR REPLACE FUNCTION sync_project_revenue()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM refresh_project_revenue(NEW.id);
  RETURN NEW;
END;
$$;

-- Créer / supprimer / rattacher une facture recalcule la recette du projet.
CREATE OR REPLACE FUNCTION sync_invoice_project_revenue()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') THEN
    PERFORM refresh_project_revenue(OLD.project_id);
  END IF;
  IF TG_OP IN ('INSERT', 'UPDATE') THEN
    PERFORM refresh_project_revenue(NEW.project_id);
    RETURN NEW;
  END IF;
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS invoices_sync_project_revenue ON invoices;
CREATE TRIGGER invoices_sync_project_revenue
  AFTER INSERT OR DELETE OR UPDATE OF project_id ON invoices
  FOR EACH ROW EXECUTE FUNCTION sync_invoice_project_revenue();
