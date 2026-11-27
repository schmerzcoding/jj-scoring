-- Step 2 of 2 — run AFTER 032 has committed successfully.

DO $$ BEGIN
  CREATE TYPE ticket_payment_method AS ENUM ('stripe', 'cash', 'transfer', 'offline');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE ticket_purchases
  ADD COLUMN IF NOT EXISTS payment_method ticket_payment_method NOT NULL DEFAULT 'stripe';

ALTER TABLE ticket_purchases
  ADD COLUMN IF NOT EXISTS recorded_by UUID REFERENCES profiles(id) ON DELETE SET NULL;

ALTER TABLE ticket_purchases
  ADD COLUMN IF NOT EXISTS is_walk_in BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_ticket_purchases_walk_in
  ON ticket_purchases(competition_id, purchased_at DESC)
  WHERE is_walk_in;

UPDATE ticket_purchases
SET payment_method = 'offline'
WHERE stripe_checkout_session_id IS NULL
  AND stripe_payment_intent_id IS NULL
  AND checkout_session_id IS NULL
  AND payment_method = 'stripe';

CREATE OR REPLACE FUNCTION is_assistant()
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'assistant'
  );
$$ LANGUAGE sql SECURITY DEFINER STABLE;

DROP POLICY IF EXISTS "Assistants view ticket types" ON ticket_types;
CREATE POLICY "Assistants view ticket types"
  ON ticket_types FOR SELECT TO authenticated
  USING (is_assistant());

DROP POLICY IF EXISTS "Assistants view ticket purchases" ON ticket_purchases;
CREATE POLICY "Assistants view ticket purchases"
  ON ticket_purchases FOR SELECT TO authenticated
  USING (is_assistant());
