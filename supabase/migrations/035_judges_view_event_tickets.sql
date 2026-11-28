-- Judges need to see who paid so the scoring list is not empty.

DROP POLICY IF EXISTS "Judges view ticket purchases for assigned events" ON ticket_purchases;
CREATE POLICY "Judges view ticket purchases for assigned events"
  ON ticket_purchases FOR SELECT TO authenticated
  USING (is_judge_for_competition(competition_id));

DROP POLICY IF EXISTS "Judges view ticket types for assigned events" ON ticket_types;
CREATE POLICY "Judges view ticket types for assigned events"
  ON ticket_types FOR SELECT TO authenticated
  USING (is_judge_for_competition(competition_id));
