"use client";

import { useState } from "react";
import { formatScore, cn } from "@/lib/utils";
import { EmptyState } from "@/components/ui/empty-state";
import {
  isPlacementFormat,
  normalizeScoringFormat,
  placementOrdinal,
} from "@/lib/scoring-formats";
import { isFinalRoundName } from "@/lib/rounds";
import type { JudgeBallot, LeaderboardEntry } from "@/lib/leaderboard";
import type { RoundScoringFormat } from "@/types/database";

interface LeaderboardProps {
  title: string;
  entries: LeaderboardEntry[];
  showAdvanced?: boolean;
  emptyMessage?: string;
  scoringFormat?: RoundScoringFormat;
  roundName?: string;
}

export function Leaderboard({
  title,
  entries,
  showAdvanced = true,
  emptyMessage = "No scores yet for this round.",
  scoringFormat,
  roundName,
}: LeaderboardProps) {
  const leaders = entries.filter((e) => e.role === "leader");
  const followers = entries.filter((e) => e.role === "follower");
  const format = normalizeScoringFormat(
    scoringFormat ?? entries[0]?.scoringFormat ?? "placement"
  );
  const isPlacement = isPlacementFormat(format);
  const highlightPodium = isFinalRoundName(roundName);

  if (entries.length === 0) {
    return (
      <div className="rounded-2xl border border-border bg-surface-overlay p-6 shadow-lg shadow-black/20">
        <h3 className="text-lg font-semibold text-foreground">{title}</h3>
        <EmptyState title={emptyMessage} compact className="mt-2" />
      </div>
    );
  }

  return (
    <div className="max-w-full min-w-0 overflow-hidden rounded-2xl border border-border bg-surface-overlay p-4 shadow-lg shadow-black/20 sm:p-6">
      <h3 className="text-lg font-semibold text-foreground">{title}</h3>
      <div className="mt-4 grid min-w-0 gap-8 xl:grid-cols-2">
        <LeaderboardColumn
          label="Leaders"
          entries={leaders}
          showAdvanced={showAdvanced}
          scoringFormat={format}
          isPlacement={isPlacement}
          highlightPodium={highlightPodium}
        />
        <LeaderboardColumn
          label="Followers"
          entries={followers}
          showAdvanced={showAdvanced}
          scoringFormat={format}
          isPlacement={isPlacement}
          highlightPodium={highlightPodium}
        />
      </div>
    </div>
  );
}

function judgeColumns(entries: LeaderboardEntry[]) {
  const columns = new Map<string, string>();
  for (const entry of entries) {
    for (const ballot of entry.judgeBallots ?? []) {
      if (!columns.has(ballot.judgeId)) {
        columns.set(ballot.judgeId, ballot.judgeName);
      }
    }
  }
  return [...columns.entries()]
    .map(([judgeId, name]) => ({ judgeId, name }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

function ballotForJudge(
  entry: LeaderboardEntry,
  judgeId: string
): JudgeBallot | undefined {
  return entry.judgeBallots?.find((ballot) => ballot.judgeId === judgeId);
}

function podiumNameClass(rank: number, highlightPodium: boolean): string {
  if (!highlightPodium) return "font-medium text-foreground";
  if (rank === 1) {
    return "rounded-md bg-gradient-to-r from-amber-200 to-yellow-500 px-2 py-0.5 font-semibold text-amber-950 shadow-sm shadow-amber-900/30 ring-1 ring-amber-100/80";
  }
  if (rank === 2) {
    return "rounded-md bg-gradient-to-r from-zinc-100 to-slate-400 px-2 py-0.5 font-semibold text-zinc-900 shadow-sm shadow-zinc-900/30 ring-1 ring-zinc-50/80";
  }
  if (rank === 3) {
    return "rounded-md bg-gradient-to-r from-amber-700 to-orange-800 px-2 py-0.5 font-semibold text-amber-50 shadow-sm shadow-orange-950/40 ring-1 ring-amber-500/50";
  }
  return "font-medium text-foreground";
}

function CompetitorName({
  name,
  rank,
  highlightPodium,
}: {
  name: string;
  rank: number;
  highlightPodium: boolean;
}) {
  return (
    <span className={cn("break-words", podiumNameClass(rank, highlightPodium))}>
      {name}
    </span>
  );
}

function placementAverage(entry: LeaderboardEntry): number {
  const scores = (entry.judgeBallots ?? [])
    .map((ballot) => ballot.score)
    .filter((score): score is number => score != null && Number.isFinite(score));
  if (scores.length > 0) {
    return scores.reduce((sum, score) => sum + score, 0) / scores.length;
  }
  if (entry.judgeCount > 0) {
    if (entry.averageScore > 0) return entry.averageScore;
    return entry.totalScore / entry.judgeCount;
  }
  return entry.averageScore;
}

function JudgeVoteCell({
  ballot,
  scoringFormat,
  isPlacement,
}: {
  ballot: JudgeBallot | undefined;
  scoringFormat: RoundScoringFormat;
  isPlacement: boolean;
}) {
  const [showCoef, setShowCoef] = useState(false);

  if (!ballot || (ballot.score == null && ballot.advanceVote == null)) {
    return <span className="text-muted-foreground">—</span>;
  }

  if (scoringFormat === "vote_coefficient") {
    const label =
      ballot.advanceVote === true
        ? "Yes"
        : ballot.advanceVote === false
          ? "No"
          : "—";
    const coef =
      ballot.score != null ? `coef ${formatScore(ballot.score)}` : null;

    return (
      <button
        type="button"
        className="group relative inline-flex cursor-pointer justify-center rounded-md px-1 py-0.5"
        onClick={() => setShowCoef((open) => !open)}
        aria-expanded={showCoef}
        aria-label={coef ? `${label}, ${coef}` : label}
      >
        <span
          className={
            ballot.advanceVote === true
              ? "font-semibold text-emerald-300"
              : ballot.advanceVote === false
                ? "font-semibold text-red-300"
                : "text-muted-foreground"
          }
        >
          {label}
        </span>
        {coef && (
          <span
            className={cn(
              "pointer-events-none absolute bottom-full left-1/2 z-20 mb-1 -translate-x-1/2 whitespace-nowrap rounded-md bg-zinc-950 px-2 py-1 text-[11px] font-medium text-zinc-100 ring-1 ring-border",
              showCoef ? "block" : "hidden group-hover:block"
            )}
          >
            {coef}
          </span>
        )}
      </button>
    );
  }

  if (isPlacement && ballot.score != null) {
    return (
      <span className="font-medium text-foreground">
        {placementOrdinal(Math.round(ballot.score))}
      </span>
    );
  }

  return (
    <span className="font-medium text-foreground">
      {ballot.score != null ? formatScore(ballot.score) : "—"}
    </span>
  );
}

function LeaderboardColumn({
  label,
  entries,
  showAdvanced,
  scoringFormat,
  isPlacement,
  highlightPodium,
}: {
  label: string;
  entries: LeaderboardEntry[];
  showAdvanced: boolean;
  scoringFormat: RoundScoringFormat;
  isPlacement: boolean;
  highlightPodium: boolean;
}) {
  const judges = judgeColumns(entries);

  return (
    <div className="min-w-0 max-w-full">
      <h4 className="mb-2 text-sm font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </h4>
      {entries.length === 0 ? (
        <EmptyState title="No participants" compact className="py-2" />
      ) : (
        <>
          <div className="space-y-3 sm:hidden">
            {entries.map((entry) => (
              <div
                key={entry.registrationId}
                className="rounded-xl border border-border bg-surface-raised/40 p-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-medium text-muted-foreground">
                        {entry.rankInRole}
                      </span>
                      <CompetitorName
                        name={entry.displayName}
                        rank={entry.rankInRole}
                        highlightPodium={highlightPodium}
                      />
                      {showAdvanced && entry.advanced && (
                        <span className="rounded-full bg-emerald-950/60 px-2 py-0.5 text-xs font-medium text-emerald-300 ring-1 ring-emerald-800/50">
                          Advances
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="shrink-0 text-right text-muted">
                    <EntryTotals
                      entry={entry}
                      scoringFormat={scoringFormat}
                    />
                  </div>
                </div>
                {judges.length > 0 && (
                  <div className="mt-3 grid grid-cols-4 gap-2">
                    {judges.map((judge) => (
                      <div key={judge.judgeId} className="min-w-0 text-center">
                        <p className="truncate text-[10px] font-medium text-muted-foreground">
                          {judge.name}
                        </p>
                        <div className="mt-0.5">
                          <JudgeVoteCell
                            ballot={ballotForJudge(entry, judge.judgeId)}
                            scoringFormat={scoringFormat}
                            isPlacement={isPlacement}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="hidden min-w-0 max-w-full overflow-x-auto overscroll-x-contain sm:block">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs text-muted-foreground">
                  <th className="whitespace-nowrap py-2 pr-2 font-medium">#</th>
                  <th className="py-2 pr-3 font-medium">Name</th>
                  {judges.map((judge) => (
                    <th
                      key={judge.judgeId}
                      className="whitespace-nowrap px-1.5 py-2 text-center font-medium"
                    >
                      {judge.name}
                    </th>
                  ))}
                  <th className="whitespace-nowrap py-2 pl-2 text-right font-medium">
                    {isPlacement ? "Avg" : scoringFormat === "vote_coefficient" ? "Yes" : "Total"}
                  </th>
                </tr>
              </thead>
              <tbody>
                {entries.map((entry) => (
                  <tr
                    key={entry.registrationId}
                    className="border-b border-border/70"
                  >
                    <td className="whitespace-nowrap py-2 pr-2 text-center font-medium text-muted-foreground">
                      {entry.rankInRole}
                    </td>
                    <td className="py-2 pr-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <CompetitorName
                          name={entry.displayName}
                          rank={entry.rankInRole}
                          highlightPodium={highlightPodium}
                        />
                        {showAdvanced && entry.advanced && (
                          <span className="rounded-full bg-emerald-950/60 px-2 py-0.5 text-xs font-medium text-emerald-300 ring-1 ring-emerald-800/50">
                            Advances
                          </span>
                        )}
                      </div>
                    </td>
                    {judges.map((judge) => (
                      <td key={judge.judgeId} className="px-1.5 py-2 text-center">
                        <JudgeVoteCell
                          ballot={ballotForJudge(entry, judge.judgeId)}
                          scoringFormat={scoringFormat}
                          isPlacement={isPlacement}
                        />
                      </td>
                    ))}
                    <td className="whitespace-nowrap py-2 pl-2 text-right text-muted">
                      <EntryTotals
                        entry={entry}
                        scoringFormat={scoringFormat}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

function EntryTotals({
  entry,
  scoringFormat,
}: {
  entry: LeaderboardEntry;
  scoringFormat: RoundScoringFormat;
}) {
  if (scoringFormat === "vote_coefficient") {
    return (
      <>
        <div className="font-semibold text-foreground">{entry.yesVotes} Yes</div>
        <div className="text-xs">coef {formatScore(entry.coefficientTotal)}</div>
      </>
    );
  }

  return (
    <>
      <div className="font-semibold text-foreground">
        avg {formatScore(placementAverage(entry))}
      </div>
      <div className="text-xs">{entry.judgeCount} judges</div>
    </>
  );
}
