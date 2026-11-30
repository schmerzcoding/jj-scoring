import { createAdminClient } from "@/lib/supabase/admin";
import { fetchWaddleCupEvents } from "@/lib/waddle-cup";
import type { RegistrationRole } from "@/types/database";

export type WaddleCupRankedDancer = {
  registrationId: string;
  name: string;
  avatarUrl: string | null;
  role: RegistrationRole;
  overallRank: number;
};

export type WaddleCupRanking = {
  competitionId: string;
  competitionName: string;
  leaders: WaddleCupRankedDancer[];
  followers: WaddleCupRankedDancer[];
};

function cleanStandingName(
  standingName: string | null,
  profileName: string | null | undefined
): string {
  const fromProfile = profileName?.trim();
  if (fromProfile) return fromProfile;
  return (standingName ?? "Unknown").replace(/^\d+\s*·\s*/, "").trim();
}

function rankingClient() {
  return createAdminClient();
}

export async function fetchWaddleCup2026Ranking(): Promise<WaddleCupRanking | null> {
  let supabase;
  try {
    supabase = rankingClient();
  } catch {
    return null;
  }

  const events = await fetchWaddleCupEvents(supabase);
  const competition = events.competition;
  if (!competition) return null;

  const { data: rounds } = await supabase
    .from("rounds")
    .select("id, name, order_index, status")
    .eq("competition_id", competition.id)
    .order("order_index", { ascending: false });

  const completedRounds = (rounds ?? []).filter(
    (round) => round.status === "completed"
  );

  if (completedRounds.length === 0) return null;

  const { data: standings } = await supabase
    .from("round_standings")
    .select("registration_id, role, display_name, rank_in_role, judge_count, round_id")
    .in(
      "round_id",
      completedRounds.map((round) => round.id)
    )
    .gt("judge_count", 0);

  const standingRows = standings ?? [];
  if (standingRows.length === 0) return null;

  const registrationIds = [...new Set(standingRows.map((row) => row.registration_id))];
  const { data: registrations } = await supabase
    .from("registrations")
    .select("id, user_id")
    .in("id", registrationIds);

  const userIds = [...new Set((registrations ?? []).map((row) => row.user_id))];
  const { data: profiles } = userIds.length
    ? await supabase.from("profiles").select("id, full_name, avatar_url").in("id", userIds)
    : { data: [] as { id: string; full_name: string; avatar_url: string | null }[] };

  const registrationById = new Map(
    (registrations ?? []).map((row) => [row.id, row])
  );
  const profileById = new Map((profiles ?? []).map((row) => [row.id, row]));

  function buildRole(role: RegistrationRole): WaddleCupRankedDancer[] {
    const seen = new Set<string>();
    const ordered: WaddleCupRankedDancer[] = [];

    for (const round of completedRounds) {
      const rows = standingRows
        .filter((row) => row.round_id === round.id && row.role === role)
        .sort((a, b) => a.rank_in_role - b.rank_in_role);

      for (const row of rows) {
        if (seen.has(row.registration_id)) continue;
        seen.add(row.registration_id);

        const registration = registrationById.get(row.registration_id);
        const profile = registration
          ? profileById.get(registration.user_id)
          : undefined;

        ordered.push({
          registrationId: row.registration_id,
          name: cleanStandingName(row.display_name, profile?.full_name),
          avatarUrl: profile?.avatar_url ?? null,
          role,
          overallRank: 0,
        });
      }
    }

    return ordered.map((dancer, index) => ({
      ...dancer,
      overallRank: index + 1,
    }));
  }

  const leaders = buildRole("leader");
  const followers = buildRole("follower");

  if (leaders.length === 0 && followers.length === 0) return null;

  return {
    competitionId: competition.id,
    competitionName: competition.name,
    leaders,
    followers,
  };
}
