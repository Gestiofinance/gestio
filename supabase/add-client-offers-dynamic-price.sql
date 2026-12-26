-- 1. Clients : plusieurs produits / offres qui intéressent le client.
-- 2. Catalogue : « Tarif dynamique » (pas de prix fixe, prix défini au devis).
-- À exécuter une seule fois dans le SQL Editor de Supabase.

ALTER TABLE clients ADD COLUMN IF NOT EXISTS interested_product_ids UUID[] NOT NULL DEFAULT '{}';

-- Reprise de l'ancienne valeur unique (interested_product_id reste rempli avec
-- la première offre pour la compatibilité).
UPDATE clients
   SET interested_product_ids = ARRAY[interested_product_id]
 WHERE interested_product_id IS NOT NULL
   AND cardinality(interested_product_ids) = 0;

CREATE INDEX IF NOT EXISTS idx_clients_interested_products ON clients USING GIN (interested_product_ids);

ALTER TABLE catalog_items ADD COLUMN IF NOT EXISTS dynamic_price BOOLEAN NOT NULL DEFAULT FALSE;
