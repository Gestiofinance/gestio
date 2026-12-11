-- Import de données Excel (Paramètres → Base de données, et /admin/imports).
-- Voir docs/import-mapping.md.
-- À exécuter une seule fois dans le SQL Editor de Supabase.

-- 1. Rôle de l'utilisateur courant, sans récursion RLS (même principe que
--    get_user_org_id() dans fix-rls-recursion.sql : plpgsql jamais inliné).
CREATE OR REPLACE FUNCTION get_user_role()
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
DECLARE
  r TEXT;
BEGIN
  SELECT role INTO r FROM profiles WHERE id = auth.uid();
  RETURN r;
END;
$$;

-- 2. Historique des imports
CREATE TABLE IF NOT EXISTS import_jobs (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE NOT NULL,
  module TEXT NOT NULL CHECK (module IN ('clients', 'projets', 'taches', 'planning', 'comptabilite')),
  file_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'en_cours' CHECK (status IN ('en_cours', 'termine', 'echec', 'annule')),
  total_rows INTEGER NOT NULL DEFAULT 0,
  inserted INTEGER NOT NULL DEFAULT 0,
  updated INTEGER NOT NULL DEFAULT 0,
  failed INTEGER NOT NULL DEFAULT 0,
  errors JSONB NOT NULL DEFAULT '[]',
  column_mapping JSONB,
  created_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  imported_by_platform BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_import_jobs_org ON import_jobs(organization_id, created_at DESC);

ALTER TABLE import_jobs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Members can view import_jobs" ON import_jobs;
CREATE POLICY "Members can view import_jobs" ON import_jobs
  FOR SELECT USING (organization_id = get_user_org_id());

-- Un import « par l'équipe Gestio » ne peut être créé qu'avec la clé
-- service_role (qui contourne la RLS), jamais depuis un compte client.
DROP POLICY IF EXISTS "Admins can create import_jobs" ON import_jobs;
CREATE POLICY "Admins can create import_jobs" ON import_jobs
  FOR INSERT WITH CHECK (
    organization_id = get_user_org_id()
    AND get_user_role() IN ('proprietaire', 'administrateur')
    AND imported_by_platform = FALSE
  );

-- Mise à jour des compteurs en fin d'import et passage au statut « annule ».
DROP POLICY IF EXISTS "Admins can update import_jobs" ON import_jobs;
CREATE POLICY "Admins can update import_jobs" ON import_jobs
  FOR UPDATE USING (
    organization_id = get_user_org_id()
    AND get_user_role() IN ('proprietaire', 'administrateur')
  );

-- 3. Événements du Planning (aucune table n'existait : le Planning n'affichait
--    que des échéances dérivées des tâches, factures, projets et relances).
CREATE TABLE IF NOT EXISTS events (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  event_type TEXT NOT NULL DEFAULT 'rendez_vous' CHECK (event_type IN ('rendez_vous', 'reunion', 'appel', 'evenement', 'autre')),
  event_date DATE NOT NULL,
  start_time TIME,
  end_time TIME,
  location TEXT,
  client_id UUID REFERENCES clients(id) ON DELETE SET NULL,
  participant_ids UUID[] NOT NULL DEFAULT '{}',
  created_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_events_org_date ON events(organization_id, event_date);

ALTER TABLE events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view events in their org" ON events;
CREATE POLICY "Users can view events in their org" ON events
  FOR SELECT USING (organization_id = get_user_org_id());
DROP POLICY IF EXISTS "Users can insert events in their org" ON events;
CREATE POLICY "Users can insert events in their org" ON events
  FOR INSERT WITH CHECK (organization_id = get_user_org_id());
DROP POLICY IF EXISTS "Users can update events in their org" ON events;
CREATE POLICY "Users can update events in their org" ON events
  FOR UPDATE USING (organization_id = get_user_org_id());
DROP POLICY IF EXISTS "Users can delete events in their org" ON events;
CREATE POLICY "Users can delete events in their org" ON events
  FOR DELETE USING (organization_id = get_user_org_id());

DROP TRIGGER IF EXISTS set_updated_at ON events;
CREATE TRIGGER set_updated_at BEFORE UPDATE ON events
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- 4. Lien vers l'import qui a CRÉÉ la ligne (NULL pour les lignes saisies à la
--    main ou seulement mises à jour par un import) — sert à « Annuler cet import ».
ALTER TABLE clients  ADD COLUMN IF NOT EXISTS import_job_id UUID REFERENCES import_jobs(id) ON DELETE SET NULL;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS import_job_id UUID REFERENCES import_jobs(id) ON DELETE SET NULL;
ALTER TABLE tasks    ADD COLUMN IF NOT EXISTS import_job_id UUID REFERENCES import_jobs(id) ON DELETE SET NULL;
ALTER TABLE events   ADD COLUMN IF NOT EXISTS import_job_id UUID REFERENCES import_jobs(id) ON DELETE SET NULL;
ALTER TABLE revenues ADD COLUMN IF NOT EXISTS import_job_id UUID REFERENCES import_jobs(id) ON DELETE SET NULL;
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS import_job_id UUID REFERENCES import_jobs(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_clients_import_job  ON clients(import_job_id)  WHERE import_job_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_projects_import_job ON projects(import_job_id) WHERE import_job_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_tasks_import_job    ON tasks(import_job_id)    WHERE import_job_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_events_import_job   ON events(import_job_id)   WHERE import_job_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_revenues_import_job ON revenues(import_job_id) WHERE import_job_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_expenses_import_job ON expenses(import_job_id) WHERE import_job_id IS NOT NULL;
