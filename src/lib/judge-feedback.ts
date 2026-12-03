import { createAdminClient } from "@/lib/supabase/admin";
import { isCrossedPlacementFormat } from "@/lib/scoring-formats";
import type { AppSupabaseClient } from "@/lib/supabase/client";
import type {
  FeedbackRequestStatus,
  JudgeFeedbackRequest,
  RegistrationRole,
} from "@/types/database";

export type FeedbackJudgeOption = {
  id: string;
  name: string;
  role: RegistrationRole;
  requested: boolean;
  status: FeedbackRequestStatus | null;
};

export type FeedbackCompetitionOption = {
  competitionId: string;
  competitionName: string;
  role: RegistrationRole;
  registrationId: string;
  reachedCrossedPlacement: boolean;
  judges: FeedbackJudgeOption[];
};

export type CompetitorFeedbackItem = {
  id: string;
  competitionName: string;
  judgeName: string;
  status: FeedbackRequestStatus;
  feedbackText: string | null;
  rating: number | null;
  createdAt: string;
};

export type JudgeIncomingRequest = {
  id: string;
  competitionName: string;
  dancerName: string;
  dancerRole: RegistrationRole;
  status: FeedbackRequestStatus;
  feedbackText: string | null;
  createdAt: string;
};

export type JudgeFeedbackScore = {
  average: number;
  ratingCount: number;
};

function oppositeRole(role: RegistrationRole): RegistrationRole {
  return role === "leader" ? "follower" : "leader";
}

function feedbackClient(fallback?: AppSupabaseClient): AppSupabaseClient {
  try {
    return createAdminClient();
  } catch {
    if (fallback) return fallback;
    throw new Error("Supabase admin credentials are not configured.");
  }
}

export function isEligibleJudgeForCompetitor(args: {
  competitorRole: RegistrationRole;
  judgeRole: RegistrationRole;
  reachedCrossedPlacement: boolean;
  scoredInCrossedRound: boolean;
  scoredInSameRoleRound: boolean;
}): boolean {
  if (args.judgeRole === args.competitorRole && args.scoredInSameRoleRound) {
    return true;
  }
  if (
    args.reachedCrossedPlacement &&
    args.judgeRole === oppositeRole(args.competitorRole) &&
    args.scoredInCrossedRound
  ) {
    return true;
  }
  return false;
}

export async function fetchJudgeFeedbackScore(
  judgeId: string,
  supabase?: AppSupabaseClient
): Promise<JudgeFeedbackScore | null> {
  const client = feedbackClient(supabase);
  const { data, error } = await client
    .from("judge_feedback_requests")
    .select("rating")
    .eq("judge_id", judgeId)
    .eq("status", "completed")
    .not("rating", "is", null);

  if (error || !data?.length) return null;

  const ratings = data
    .map((row) => row.rating)
    .filter((value): value is number => value != null);
  if (!ratings.length) return null;

  const average = ratings.reduce((sum, value) => sum + value, 0) / ratings.length;
  return { average, ratingCount: ratings.length };
}

export async function fetchCompetitorFeedbackState(
  userId: string,
  supabase?: AppSupabaseClient
): Promise<{
  competitions: FeedbackCompetitionOption[];
  requests: CompetitorFeedbackItem[];
}> {
  const client = feedbackClient(supabase);

  const { data: registrations, error: registrationError } = await client
    .from("registrations")
    .select("id, competition_id, role, status")
    .eq("user_id", userId)
    .eq("status", "approved");

  if (registrationError) {
    return { competitions: [], requests: [] };
  }

  if (!registrations?.length) {
    return { competitions: [], requests: [] };
  }

  const competitionIds = [...new Set(registrations.map((row) => row.competition_id))];
  const registrationIds = registrations.map((row) => row.id);

  const [competitionsResult, roundsResult, scoresResult, existingResult] =
    await Promise.all([
      client.from("competitions").select("id, name").in("id", competitionIds),
      client
        .from("rounds")
        .select("id, competition_id, scoring_format")
        .in("competition_id", competitionIds),
      client
        .from("scores")
        .select("registration_id, judge_id, round_id")
        .in("registration_id", registrationIds),
      client.from("judge_feedback_requests").select("*").eq("requester_id", userId),
    ]);

  const competitions = competitionsResult.data;
  const rounds = roundsResult.data;
  const scores = scoresResult.data;
  const existing = existingResult.error ? [] : existingResult.data;

  const competitionById = new Map((competitions ?? []).map((row) => [row.id, row]));
  const roundsByCompetition = new Map<string, typeof rounds>();
  for (const round of rounds ?? []) {
    const list = roundsByCompetition.get(round.competition_id) ?? [];
    list.push(round);
    roundsByCompetition.set(round.competition_id, list);
  }

  const judgeIds = [...new Set((scores ?? []).map((row) => row.judge_id))];
  const assignmentJudgeIds = new Set<string>();

  const { data: assignments } = await client
    .from("competition_judges")
    .select("competition_id, judge_id, judge_role")
    .in("competition_id", competitionIds);

  for (const row of assignments ?? []) assignmentJudgeIds.add(row.judge_id);

  const profileIds = [...new Set([...judgeIds, ...assignmentJudgeIds])];
  const { data: profiles } = profileIds.length
    ? await client.from("profiles").select("id, full_name").in("id", profileIds)
    : { data: [] as { id: string; full_name: string }[] };
  const nameById = new Map((profiles ?? []).map((row) => [row.id, row.full_name]));

  const existingByJudge = new Map(
    (existing ?? []).map((row) => [row.judge_id, row as JudgeFeedbackRequest])
  );

  const options: FeedbackCompetitionOption[] = [];

  for (const registration of registrations) {
    const competition = competitionById.get(registration.competition_id);
    if (!competition) continue;

    const competitionRounds = roundsByCompetition.get(registration.competition_id) ?? [];
    const crossedRoundIds = new Set(
      competitionRounds
        .filter((round) => isCrossedPlacementFormat(round.scoring_format))
        .map((round) => round.id)
    );

    const dancerScores = (scores ?? []).filter(
      (score) => score.registration_id === registration.id
    );
    if (dancerScores.length === 0) continue;

    const reachedCrossedPlacement = dancerScores.some((score) =>
      crossedRoundIds.has(score.round_id)
    );
    const scoredInCrossedBy = new Set(
      dancerScores
        .filter((score) => crossedRoundIds.has(score.round_id))
        .map((score) => score.judge_id)
    );
    const scoredInSameRoleRoundBy = new Set(
      dancerScores
        .filter((score) => !crossedRoundIds.has(score.round_id))
        .map((score) => score.judge_id)
    );

    const judges = (assignments ?? [])
      .filter(
        (assignment) =>
          assignment.competition_id === registration.competition_id &&
          isEligibleJudgeForCompetitor({
            competitorRole: registration.role,
            judgeRole: assignment.judge_role,
            reachedCrossedPlacement,
            scoredInCrossedRound: scoredInCrossedBy.has(assignment.judge_id),
            scoredInSameRoleRound: scoredInSameRoleRoundBy.has(
              assignment.judge_id
            ),
          })
      )
      .map((assignment) => {
        const prior = existingByJudge.get(assignment.judge_id);
        return {
          id: assignment.judge_id,
          name: nameById.get(assignment.judge_id) ?? "Judge",
          role: assignment.judge_role as RegistrationRole,
          requested: Boolean(prior),
          status: prior?.status ?? null,
        };
      })
      .sort((a, b) => {
        if (a.role !== b.role) {
          return a.role === registration.role ? -1 : 1;
        }
        return a.name.localeCompare(b.name);
      });

    if (judges.length === 0) continue;

    options.push({
      competitionId: competition.id,
      competitionName: competition.name,
      role: registration.role,
      registrationId: registration.id,
      reachedCrossedPlacement,
      judges,
    });
  }

  options.sort((a, b) => a.competitionName.localeCompare(b.competitionName));

  const requestJudgeIds = [...new Set((existing ?? []).map((row) => row.judge_id))];
  const missingNames = requestJudgeIds.filter((id) => !nameById.has(id));
  if (missingNames.length) {
    const { data: extra } = await client
      .from("profiles")
      .select("id, full_name")
      .in("id", missingNames);
    for (const row of extra ?? []) nameById.set(row.id, row.full_name);
  }

  const requests: CompetitorFeedbackItem[] = (existing ?? [])
    .map((row) => ({
      id: row.id,
      competitionName:
        competitionById.get(row.competition_id)?.name ?? "Competition",
      judgeName: nameById.get(row.judge_id) ?? "Judge",
      status: row.status,
      feedbackText: row.feedback_text,
      rating: row.rating,
      createdAt: row.created_at,
    }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return { competitions: options, requests };
}

export async function fetchJudgeIncomingRequests(
  judgeId: string,
  supabase?: AppSupabaseClient
): Promise<JudgeIncomingRequest[]> {
  const client = feedbackClient(supabase);
  const { data: rows, error } = await client
    .from("judge_feedback_requests")
    .select("*")
    .eq("judge_id", judgeId)
    .order("created_at", { ascending: false });

  if (error || !rows?.length) return [];

  const competitionIds = [...new Set(rows.map((row) => row.competition_id))];
  const requesterIds = [...new Set(rows.map((row) => row.requester_id))];
  const registrationIds = [...new Set(rows.map((row) => row.registration_id))];

  const [{ data: competitions }, { data: profiles }, { data: registrations }] =
    await Promise.all([
      client.from("competitions").select("id, name").in("id", competitionIds),
      client.from("profiles").select("id, full_name").in("id", requesterIds),
      client.from("registrations").select("id, role").in("id", registrationIds),
    ]);

  const competitionById = new Map((competitions ?? []).map((row) => [row.id, row.name]));
  const nameById = new Map((profiles ?? []).map((row) => [row.id, row.full_name]));
  const roleByRegistration = new Map(
    (registrations ?? []).map((row) => [row.id, row.role as RegistrationRole])
  );

  return rows.map((row) => ({
    id: row.id,
    competitionName: competitionById.get(row.competition_id) ?? "Competition",
    dancerName: nameById.get(row.requester_id) ?? "Dancer",
    dancerRole: roleByRegistration.get(row.registration_id) ?? "leader",
    status: row.status,
    feedbackText: row.feedback_text,
    createdAt: row.created_at,
  }));
}

export async function assertCanRequestFeedback(
  userId: string,
  competitionId: string,
  judgeId: string
): Promise<{ registrationId: string } | { error: string }> {
  const { competitions } = await fetchCompetitorFeedbackState(userId);
  const competition = competitions.find((row) => row.competitionId === competitionId);
  if (!competition) {
    return { error: "You can only request feedback for competitions you danced in." };
  }

  const judge = competition.judges.find((row) => row.id === judgeId);
  if (!judge) {
    return { error: "That judge is not available for feedback for this competition." };
  }
  if (judge.requested) {
    return { error: "You have already requested feedback from this judge." };
  }

  return { registrationId: competition.registrationId };
}
