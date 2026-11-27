-- Competitor bib numbers, assigned at competitor check-in (arrival order).
-- Leaders: 01, 02, …  Followers: 101, 102, …

ALTER TABLE registrations
  ADD COLUMN IF NOT EXISTS competitor_number INT;

ALTER TABLE registrations
  ADD COLUMN IF NOT EXISTS competitor_checked_in_at TIMESTAMPTZ;

ALTER TABLE registrations
  ADD COLUMN IF NOT EXISTS competitor_checked_in_by UUID REFERENCES profiles(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_registrations_competitor_number
  ON registrations (competition_id, competitor_number)
  WHERE competitor_number IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_registrations_competitor_checkin
  ON registrations (competition_id, role, competitor_number);

CREATE OR REPLACE FUNCTION check_in_competitor(p_registration_id UUID)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_reg registrations%ROWTYPE;
  v_next INT;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  SELECT * INTO v_reg
  FROM registrations
  WHERE id = p_registration_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Registration not found';
  END IF;

  IF NOT (
    is_admin()
    OR (is_organizer() AND owns_competition(v_reg.competition_id))
    OR is_assistant()
  ) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  IF v_reg.status <> 'approved' THEN
    RAISE EXCEPTION 'Only approved competitors can be checked in';
  END IF;

  IF v_reg.competitor_number IS NOT NULL THEN
    RETURN v_reg.competitor_number;
  END IF;

  PERFORM 1
  FROM registrations
  WHERE competition_id = v_reg.competition_id
    AND role = v_reg.role
  FOR UPDATE;

  IF v_reg.role = 'leader' THEN
    SELECT COALESCE(MAX(competitor_number), 0) + 1
    INTO v_next
    FROM registrations
    WHERE competition_id = v_reg.competition_id
      AND role = 'leader'
      AND competitor_number IS NOT NULL;
  ELSE
    SELECT COALESCE(MAX(competitor_number), 100) + 1
    INTO v_next
    FROM registrations
    WHERE competition_id = v_reg.competition_id
      AND role = 'follower'
      AND competitor_number IS NOT NULL;
  END IF;

  UPDATE registrations
  SET
    competitor_number = v_next,
    competitor_checked_in_at = NOW(),
    competitor_checked_in_by = auth.uid()
  WHERE id = p_registration_id;

  RETURN v_next;
END;
$$;

GRANT EXECUTE ON FUNCTION check_in_competitor(UUID) TO authenticated;
