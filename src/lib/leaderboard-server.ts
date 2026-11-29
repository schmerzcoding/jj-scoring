import {
  buildLeaderboard,
  getEligibleParticipants,
  getPreviousRound,
  displayName,
  type LeaderboardEntry,
  type ParticipantRow,
} from "@/lib/leaderboard";
import {
  enrichLeaderboardWithBallots,
  fetchJudgeRoles,
  standingsToLeaderboard,
} from "@/lib/round-actions";
import { normalizeScoringFormat } from "@/lib/scoring-formats";
import { createAdminClient } from "@/lib/supabase/admin";
import type { AppSupabaseClient } from "@/lib/supabase/client";
import type { Round } from "@/types/database";

function scoresClient(fallback: AppSupabaseClient): AppSupabaseClient {
  try {
    return createAdminClient();
  } catch {
    return fallback;
  }
}

export async function getAdvancedIdsForRound(
  supabase: AppSupabaseClient,
  allRounds: Round[],
  round: Round
): Promise<Set<string>> {
  const previousRound = getPreviousRound(allRounds, round);
  if (!previousRound) return new Set();

  const { data } = await supabase
    .from("round_standings")
    .select("registration_id")
    .eq("round_id", previousRound.id)
    .eq("advanced", true);

  return new Set(data?.map((row) => row.registration_id) ?? []);
}

export async function getLeaderboardForRoundServer(
  supabase: AppSupabaseClient,
  round: Round,
  allRounds: Round[],
  participants: ParticipantRow[] = []
): Promise<LeaderboardEntry[]> {
  const scoringFormat = normalizeScoringFormat(round.scoring_format);

  const { data: standings } = await supabase
    .from("round_standings")
    .select("*")
    .eq("round_id", round.id)
    .order("rank_in_role");

  const ballotClient = scoresClient(supabase);

  if (standings && standings.length > 0) {
    const nameById =
      participants.length > 0
        ? new Map(
            participants.map((p) => [p.id, displayName(p)])
          )
        : undefined;
    return enrichLeaderboardWithBallots(
      ballotClient,
      round,
      standingsToLeaderboard(standings, nameById, scoringFormat)
    );
  }

  if (round.status !== "completed") {
    const advancedIds = await getAdvancedIdsForRound(supabase, allRounds, round);
    const eligible = getEligibleParticipants(
      round,
      allRounds,
      participants,
      advancedIds
    );

    const judgeRoles = await fetchJudgeRoles(ballotClient, round.competition_id);

    const { data: scores } = await ballotClient
      .from("scores")
      .select("registration_id, score, advance_vote, judge_id")
      .eq("round_id", round.id);

    const entries = buildLeaderboard(
      eligible,
      scores ?? [],
      round.max_advance_leaders,
      round.max_advance_followers,
      scoringFormat,
      judgeRoles
    );

    return enrichLeaderboardWithBallots(ballotClient, round, entries);
  }

  return [];
}

export async function getPublishedRoundLeaderboards(
  supabase: AppSupabaseClient,
  competitionId: string,
  allRounds: Round[],
  participants: ParticipantRow[] = []
) {
  const publishedRounds = allRounds.filter(
    (round) => round.leaderboard_published === true
  );

  if (!publishedRounds.length) return [];

  const results = [];
  for (const round of publishedRounds) {
    const entries = await getLeaderboardForRoundServer(
      supabase,
      round,
      allRounds,
      participants
    );

    results.push({ round, entries });
  }

  return results;
}

export async function getCompletedRoundLeaderboards(
  supabase: AppSupabaseClient,
  allRounds: Round[],
  participants: ParticipantRow[] = []
) {
  const client = scoresClient(supabase);
  const rounds = [...allRounds]
    .filter(
      (round) =>
        round.status === "completed" || round.leaderboard_published === true
    )
    .sort((a, b) => a.order_index - b.order_index);

  if (!rounds.length) return [];

  const results = [];
  for (const round of rounds) {
    const entries = await getLeaderboardForRoundServer(
      client,
      round,
      allRounds,
      participants
    );
    if (entries.length === 0) continue;
    results.push({ round, entries });
  }

  return results;
}
