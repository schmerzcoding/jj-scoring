-- Competitor requests for optional written feedback from judges,
-- plus 1–5 ratings that feed a private judge "feedback score".

CREATE TYPE feedback_request_status AS ENUM ('pending', 'completed', 'declined');

CREATE TABLE judge_feedback_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  competition_id UUID NOT NULL REFERENCES competitions(id) ON DELETE CASCADE,
  requester_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  registration_id UUID NOT NULL REFERENCES registrations(id) ON DELETE CASCADE,
  judge_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  status feedback_request_status NOT NULL DEFAULT 'pending',
  feedback_text TEXT,
  submitted_at TIMESTAMPTZ,
  rating SMALLINT,
  rated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT judge_feedback_rating_range
    CHECK (rating IS NULL OR (rating >= 1 AND rating <= 5)),
  CONSTRAINT judge_feedback_completed_has_text
    CHECK (
      status <> 'completed'
      OR (feedback_text IS NOT NULL AND length(trim(feedback_text)) > 0)
    ),
  CONSTRAINT judge_feedback_once_per_judge
    UNIQUE (requester_id, judge_id)
);

CREATE INDEX idx_feedback_requests_judge_status
  ON judge_feedback_requests (judge_id, status);

CREATE INDEX idx_feedback_requests_requester
  ON judge_feedback_requests (requester_id);

CREATE INDEX idx_feedback_requests_competition
  ON judge_feedback_requests (competition_id);

ALTER TABLE judge_feedback_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Requester and judge can read their feedback requests"
  ON judge_feedback_requests FOR SELECT TO authenticated
  USING (
    requester_id = auth.uid()
    OR judge_id = auth.uid()
    OR is_admin()
  );
