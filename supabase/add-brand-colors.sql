-- Charte graphique : jusqu'à 3 couleurs d'entreprise (Paramètres → Documents).
-- brand_color (principale) existe déjà ; secondaire et tertiaire sont facultatives.
-- À exécuter une seule fois dans le SQL Editor de Supabase.

ALTER TABLE organizations ADD COLUMN IF NOT EXISTS brand_color_secondary TEXT;
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS brand_color_tertiary TEXT;
