"use client";

import { useEffect, useState } from "react";
import { createClient, fromTable } from "@/lib/supabase/client";
import { useRouter } from "next/navigation";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/status-badge";
import { Leaderboard } from "@/components/leaderboard";
import { completeRound, fetchLeaderboardForRound } from "@/lib/round-actions";
import { scoringFormatLabel } from "@/lib/scoring-formats";
import { isFinalRoundName } from "@/lib/rounds";
import { cn } from "@/lib/utils";
import type { LeaderboardEntry, ParticipantRow } from "@/lib/leaderboard";
import type { Round, RoundScoringFormat } from "@/types/database";

export function RoundsPanel({
  competitionId,
  rounds,
  participants,
  readOnly = false,
}: {
  competitionId: string;
  rounds: Round[];
  participants: ParticipantRow[];
  readOnly?: boolean;
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [roleType, setRoleType] = useState<"leader" | "follower" | "both">("both");
  const [scoringFormat, setScoringFormat] =
    useState<RoundScoringFormat>("placement");
  const [loading, setLoading] = useState(false);
  const [leaderboards, setLeaderboards] = useState<Record<string, LeaderboardEntry[]>>({});
  const [loadingBoard, setLoadingBoard] = useState<string | null>(null);
  const [previewRoundId, setPreviewRoundId] = useState<string | null>(null);

  async function addRound(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setLoading(true);

    const trimmedName = name.trim();
    const isFinal = isFinalRoundName(trimmedName);
    const supabase = createClient();
    await fromTable(supabase, "rounds").insert({
      competition_id: competitionId,
      name: trimmedName,
      order_index: rounds.length,
      role_type: roleType,
      scoring_format: scoringFormat,
      status: "pending",
      leaderboard_published: false,
      ...(isFinal
        ? { max_advance_leaders: null, max_advance_followers: null }
        : {}),
    });

    setName("");
    setLoading(false);
    router.refresh();
  }

  async function setRoundStatus(roundId: string, status: Round["status"]) {
    const supabase = createClient();

    if (status === "active") {
      await fromTable(supabase, "rounds")
        .update({ status: "pending" })
        .eq("competition_id", competitionId)
        .eq("status", "active");
    }

    await fromTable(supabase, "rounds").update({ status }).eq("id", roundId);
    router.refresh();
  }

  async function saveAdvanceSettings(
    round: Round,
    maxLeaders: string,
    maxFollowers: string
  ) {
    const supabase = createClient();
    await fromTable(supabase, "rounds")
      .update({
        max_advance_leaders: maxLeaders ? parseInt(maxLeaders, 10) : null,
        max_advance_followers: maxFollowers ? parseInt(maxFollowers, 10) : null,
      })
      .eq("id", round.id);
    router.refresh();
  }

  async function togglePublish(round: Round, published: boolean) {
    const supabase = createClient();
    const { error } = await fromTable(supabase, "rounds")
      .update({ leaderboard_published: published })
      .eq("id", round.id);

    if (error) {
      alert(`Could not update publish setting: ${error.message}`);
      return;
    }

    router.refresh();
  }

  async function handleCompleteRound(round: Round) {
    setLoading(true);
    const roundToComplete = isFinalRoundName(round.name)
      ? { ...round, max_advance_leaders: null, max_advance_followers: null }
      : round;
    const result = await completeRound(roundToComplete, rounds, participants);
    setLoading(false);

    if (result.error) {
      alert(result.error);
      return;
    }

    router.refresh();
  }

  async function loadLeaderboard(round: Round) {
    setLoadingBoard(round.id);
    const supabase = createClient();
    const liveRound =
      round.status === "completed"
        ? { ...round, status: "active" as const }
        : round;
    const entries = await fetchLeaderboardForRound(
      supabase,
      liveRound,
      rounds,
      participants
    );
    setLeaderboards((prev) => ({ ...prev, [round.id]: entries }));
    setLoadingBoard(null);
    return entries;
  }

  async function previewLeaderboard(round: Round) {
    await loadLeaderboard(round);
    setPreviewRoundId(round.id);
  }

  const previewRound = rounds.find((round) => round.id === previewRoundId) ?? null;

  return (
    <Card title="Rounds" description="Manage phases, advancement, and leaderboards">
      {rounds.length > 0 && (
        <div className="mb-6 space-y-6">
          {rounds.map((round) => (
            <RoundRow
              key={round.id}
              round={round}
              entries={leaderboards[round.id]}
              loadingBoard={loadingBoard === round.id}
              onActivate={() => setRoundStatus(round.id, "active")}
              onComplete={() => handleCompleteRound(round)}
              onSaveAdvance={saveAdvanceSettings}
              onTogglePublish={togglePublish}
              onLoadLeaderboard={() => void loadLeaderboard(round)}
              onPreviewLeaderboard={() => void previewLeaderboard(round)}
              busy={loading}
              readOnly={readOnly}
            />
          ))}
        </div>
      )}

      {!readOnly && (
      <form onSubmit={addRound} className="flex flex-wrap items-end gap-3 border-t border-border pt-4">
        <Input
          label="Round name"
          placeholder="e.g. Play-in, Phase 1, Semifinal, Final"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <Select
          label="Role type"
          value={roleType}
          onChange={(e) =>
            setRoleType(e.target.value as "leader" | "follower" | "both")
          }
          options={[
            { value: "both", label: "Both" },
            { value: "leader", label: "Leaders only" },
            { value: "follower", label: "Followers only" },
          ]}
        />
        <Select
          label="Scoring format"
          value={scoringFormat}
          onChange={(e) =>
            setScoringFormat(e.target.value as RoundScoringFormat)
          }
          options={[
            { value: "placement", label: "Placement (1st, 2nd, 3rd…)" },
            {
              value: "crossed_placement",
              label: "Crossed placement (judges score both roles)",
            },
            {
              value: "vote_coefficient",
              label: "Yes/No + coefficient (tiebreak)",
            },
          ]}
        />
        <Button type="submit" size="sm" disabled={loading}>
          Add Round
        </Button>
      </form>
      )}

      {previewRound && (
        <LeaderboardPreviewModal
          round={previewRound}
          entries={leaderboards[previewRound.id] ?? []}
          onClose={() => setPreviewRoundId(null)}
        />
      )}
    </Card>
  );
}

function RoundRow({
  round,
  entries,
  loadingBoard,
  onActivate,
  onComplete,
  onSaveAdvance,
  onTogglePublish,
  onLoadLeaderboard,
  onPreviewLeaderboard,
  busy,
  readOnly = false,
}: {
  round: Round;
  entries?: LeaderboardEntry[];
  loadingBoard: boolean;
  onActivate: () => void;
  onComplete: () => void;
  onSaveAdvance: (round: Round, leaders: string, followers: string) => void;
  onTogglePublish: (round: Round, published: boolean) => void;
  onLoadLeaderboard: () => void;
  onPreviewLeaderboard: () => void;
  busy: boolean;
  readOnly?: boolean;
}) {
  const isFinal = isFinalRoundName(round.name);
  const [maxLeaders, setMaxLeaders] = useState(
    round.max_advance_leaders?.toString() ?? ""
  );
  const [maxFollowers, setMaxFollowers] = useState(
    round.max_advance_followers?.toString() ?? ""
  );

  return (
    <div className="rounded-xl border border-border bg-surface-raised p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <span className="font-medium text-foreground">{round.name}</span>
          <span className="ml-2 text-sm capitalize text-muted">
            ({round.role_type})
          </span>
          <span className="ml-2 text-xs text-muted-foreground">
            {scoringFormatLabel(round.scoring_format ?? "placement")}
          </span>
          {isFinal && (
            <span className="ml-2 text-xs font-medium text-muted">
              Last round — no advancement
            </span>
          )}
          {round.leaderboard_published && (
            <span className="ml-2 text-xs font-medium text-emerald-400">
              Leaderboard published
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={round.status} />
          {!readOnly && round.status === "pending" && (
            <Button size="sm" onClick={onActivate}>
              Activate
            </Button>
          )}
          {!readOnly && round.status === "active" && (
            <Button size="sm" variant="secondary" onClick={onComplete} disabled={busy}>
              {isFinal ? "Complete scoring" : "Complete & calculate advancement"}
            </Button>
          )}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-end gap-3">
        {!isFinal && (
          <>
            <Input
              label="Leaders advancing"
              type="number"
              min="0"
              placeholder="e.g. 30"
              value={maxLeaders}
              onChange={(e) => setMaxLeaders(e.target.value)}
              className="w-36"
              disabled={readOnly}
            />
            <Input
              label="Followers advancing"
              type="number"
              min="0"
              placeholder="e.g. 30"
              value={maxFollowers}
              onChange={(e) => setMaxFollowers(e.target.value)}
              className="w-36"
              disabled={readOnly}
            />
            {!readOnly && (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => onSaveAdvance(round, maxLeaders, maxFollowers)}
              >
                Save advancement
              </Button>
            )}
          </>
        )}
        <Button size="sm" variant="ghost" onClick={onLoadLeaderboard} loading={loadingBoard}>
          {loadingBoard ? "Loading..." : "Show leaderboard"}
        </Button>
        <Button
          size="sm"
          variant="secondary"
          onClick={onPreviewLeaderboard}
          loading={loadingBoard}
        >
          Preview leaderboard
        </Button>
        {round.status === "completed" && (
          readOnly ? (
            <span className="pb-2 text-sm text-muted">
              {round.leaderboard_published
                ? "Leaderboard published"
                : "Leaderboard not published"}
            </span>
          ) : (
            <label className="flex items-center gap-2 pb-2 text-sm text-foreground">
              <input
                type="checkbox"
                checked={round.leaderboard_published}
                onChange={(e) => onTogglePublish(round, e.target.checked)}
                className="rounded border-border bg-surface-raised text-brand-500 focus:ring-brand-600/30"
              />
              Publish leaderboard publicly
            </label>
          )
        )}
      </div>

      {entries && (
        <div className="mt-4">
          <Leaderboard
            title={`${round.name} — Leaderboard`}
            entries={entries}
            showAdvanced={round.status === "completed" && !isFinal}
            scoringFormat={round.scoring_format ?? "placement"}
            roundName={round.name}
          />
        </div>
      )}
    </div>
  );
}

function leaderboardCompleteness(entries: LeaderboardEntry[]) {
  if (entries.length === 0) {
    return { missingScores: true, uneven: false, minJudges: 0, maxJudges: 0 };
  }
  const counts = entries.map((entry) => entry.judgeCount);
  const minJudges = Math.min(...counts);
  const maxJudges = Math.max(...counts);
  return {
    missingScores: minJudges === 0,
    uneven: minJudges !== maxJudges,
    minJudges,
    maxJudges,
  };
}

function LeaderboardPreviewModal({
  round,
  entries,
  onClose,
}: {
  round: Round;
  entries: LeaderboardEntry[];
  onClose: () => void;
}) {
  const isFinal = isFinalRoundName(round.name);
  const completeness = leaderboardCompleteness(entries);

  useEffect(() => {
    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    const previousOverflow = document.body.style.overflow;
    document.addEventListener("keydown", handleEscape);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", handleEscape);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 backdrop-blur-sm sm:items-center"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-4xl overflow-x-hidden overflow-y-auto rounded-2xl border border-border bg-surface-overlay p-4 shadow-2xl shadow-black/50 sm:p-6"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="preview-leaderboard-title"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-amber-300">
              Preview — not public
            </p>
            <h3
              id="preview-leaderboard-title"
              className="mt-1 text-lg font-semibold text-foreground"
            >
              {round.name} leaderboard preview
            </h3>
            <p className="mt-1 text-sm text-muted">
              {round.leaderboard_published
                ? "This round is already published. Uncheck “Publish leaderboard publicly” to hide it."
                : "Only staff can see this. Publish it when the scores look correct."}
            </p>
          </div>
          <Button size="sm" variant="ghost" onClick={onClose}>
            Close
          </Button>
        </div>

        {(completeness.missingScores || completeness.uneven) && (
          <div
            className={cn(
              "mt-4 rounded-xl border p-3 text-sm",
              completeness.missingScores
                ? "border-amber-800/50 bg-amber-950/40 text-amber-200"
                : "border-sky-800/50 bg-sky-950/40 text-sky-100"
            )}
          >
            {completeness.missingScores
              ? "Some competitors have no scores yet. Wait for all judges before publishing."
              : `Score coverage is uneven (${completeness.minJudges}–${completeness.maxJudges} judges per competitor). Check for missing votes.`}
          </div>
        )}

        <div className="mt-4">
          <Leaderboard
            title={`${round.name} — Preview`}
            entries={entries}
            showAdvanced={round.status === "completed" && !isFinal}
            scoringFormat={round.scoring_format ?? "placement"}
            roundName={round.name}
            emptyMessage="No scores yet for this round."
          />
        </div>
      </div>
    </div>
  );
}
