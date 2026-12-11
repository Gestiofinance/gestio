-- Affiliés personnalisés par le super admin (/admin/affiliation) :
-- type d'affiliation (Standard, Premium, Partenaire, Ambassadeur… ou libellé
-- libre), taux de commission propre à l'affilié (NULL = taux global de
-- app_settings.affiliate_commission_rate) et utilisateur désigné.
-- Comme les autres tables d'affiliation : RLS sans policy permissive, tout
-- passe par les routes API avec le client admin.
-- À exécuter une seule fois dans le SQL Editor de Supabase (après add-affiliation.sql).

ALTER TABLE affiliates ADD COLUMN IF NOT EXISTS tier TEXT NOT NULL DEFAULT 'Standard';
ALTER TABLE affiliates ADD COLUMN IF NOT EXISTS commission_rate NUMERIC(5,2)
  CHECK (commission_rate IS NULL OR (commission_rate >= 0 AND commission_rate <= 100));
ALTER TABLE affiliates ADD COLUMN IF NOT EXISTS profile_id UUID REFERENCES profiles(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_affiliate_clicks_created ON affiliate_clicks(affiliate_id, created_at);
CREATE INDEX IF NOT EXISTS idx_affiliate_commissions_created ON affiliate_commissions(affiliate_id, created_at);
