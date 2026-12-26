-- Mode de paiement reçu pour une facture (Wave, Orange Money, espèces,
-- virement, chèque…), affiché sur la facture et le PDF. Facultatif.
-- À exécuter une seule fois dans le SQL Editor de Supabase.

ALTER TABLE invoices ADD COLUMN IF NOT EXISTS payment_method TEXT;
