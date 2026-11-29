-- Organizers, assigned judges, and the public (published rounds) can see
-- individual scores so leaderboards can show a column per judge.

DROP POLICY IF EXISTS "Organizers view scores for own events" ON scores;
CREATE POLICY "Organizers view scores for own events"
  ON scores FOR SELECT TO authenticated
  USING (
    is_organizer()
    AND EXISTS (
      SELECT 1 FROM rounds r
      WHERE r.id = round_id
        AND owns_competition(r.competition_id)
    )
  );

DROP POLICY IF EXISTS "Judges view scores for assigned competitions" ON scores;
CREATE POLICY "Judges view scores for assigned competitions"
  ON scores FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM rounds r
      WHERE r.id = round_id
        AND is_judge_for_competition(r.competition_id)
    )
  );

DROP POLICY IF EXISTS "Published round scores are public" ON scores;
CREATE POLICY "Published round scores are public"
  ON scores FOR SELECT TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1 FROM rounds r
      WHERE r.id = round_id
        AND r.leaderboard_published = true
    )
  );
