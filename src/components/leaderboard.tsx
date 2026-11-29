import { formatScore } from "@/lib/utils";
import { EmptyState } from "@/components/ui/empty-state";
import {
  isPlacementFormat,
  normalizeScoringFormat,
  placementOrdinal,
} from "@/lib/scoring-formats";
import type { JudgeBallot, LeaderboardEntry } from "@/lib/leaderboard";
import type { RoundScoringFormat } from "@/types/database";

interface LeaderboardProps {
  title: string;
  entries: LeaderboardEntry[];
  showAdvanced?: boolean;
  emptyMessage?: string;
  scoringFormat?: RoundScoringFormat;
}

export function Leaderboard({
  title,
  entries,
  showAdvanced = true,
  emptyMessage = "No scores yet for this round.",
  scoringFormat,
}: LeaderboardProps) {
  const leaders = entries.filter((e) => e.role === "leader");
  const followers = entries.filter((e) => e.role === "follower");
  const format = normalizeScoringFormat(
    scoringFormat ?? entries[0]?.scoringFormat ?? "placement"
  );
  const isPlacement = isPlacementFormat(format);

  if (entries.length === 0) {
    return (
      <div className="rounded-2xl border border-border bg-surface-overlay p-6 shadow-lg shadow-black/20">
        <h3 className="text-lg font-semibold text-foreground">{title}</h3>
        <EmptyState title={emptyMessage} compact className="mt-2" />
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-border bg-surface-overlay p-6 shadow-lg shadow-black/20">
      <h3 className="text-lg font-semibold text-foreground">{title}</h3>
      <div className="mt-4 grid gap-8 xl:grid-cols-2">
        <LeaderboardColumn
          label="Leaders"
          entries={leaders}
          showAdvanced={showAdvanced}
          scoringFormat={format}
          isPlacement={isPlacement}
        />
        <LeaderboardColumn
          label="Followers"
          entries={followers}
          showAdvanced={showAdvanced}
          scoringFormat={format}
          isPlacement={isPlacement}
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

function JudgeVoteCell({
  ballot,
  scoringFormat,
  isPlacement,
}: {
  ballot: JudgeBallot | undefined;
  scoringFormat: RoundScoringFormat;
  isPlacement: boolean;
}) {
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
      <span className="group relative inline-flex cursor-default justify-center">
        <span
          className={
            ballot.advanceVote === true
              ? "font-semibold text-emerald-300"
              : ballot.advanceVote === false
                ? "font-semibold text-red-300"
                : "text-muted-foreground"
          }
          title={coef ?? undefined}
        >
          {label}
        </span>
        {coef && (
          <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-zinc-950 px-2 py-1 text-[11px] font-medium text-zinc-100 ring-1 ring-border group-hover:block">
            {coef}
          </span>
        )}
      </span>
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
}: {
  label: string;
  entries: LeaderboardEntry[];
  showAdvanced: boolean;
  scoringFormat: RoundScoringFormat;
  isPlacement: boolean;
}) {
  const judges = judgeColumns(entries);

  return (
    <div>
      <h4 className="mb-2 text-sm font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </h4>
      {entries.length === 0 ? (
        <EmptyState title="No participants" compact className="py-2" />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-max border-collapse text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                <th className="sticky left-0 bg-surface-overlay py-2 pr-2 font-medium">
                  #
                </th>
                <th className="sticky left-6 bg-surface-overlay py-2 pr-3 font-medium">
                  Name
                </th>
                {judges.map((judge) => (
                  <th
                    key={judge.judgeId}
                    className="px-1.5 py-2 text-center font-medium"
                  >
                    {judge.name}
                  </th>
                ))}
                <th className="py-2 pl-2 text-right font-medium">Total</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry) => (
                <tr key={entry.registrationId} className="border-b border-border/70">
                  <td className="sticky left-0 bg-surface-overlay py-2 pr-2 text-center font-medium text-muted-foreground">
                    {entry.rankInRole}
                  </td>
                  <td className="sticky left-6 bg-surface-overlay py-2 pr-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-foreground">
                        {entry.displayName}
                      </span>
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
                  <td className="py-2 pl-2 text-right text-muted">
                    {scoringFormat === "vote_coefficient" ? (
                      <>
                        <div className="font-semibold text-foreground">
                          {entry.yesVotes} Yes
                        </div>
                        <div className="text-xs">
                          coef {formatScore(entry.coefficientTotal)}
                        </div>
                      </>
                    ) : isPlacement ? (
                      <>
                        <div className="font-semibold text-foreground">
                          avg {formatScore(entry.averageScore)}
                        </div>
                        <div className="text-xs">
                          {entry.judgeCount} judges
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="font-semibold text-foreground">
                          {formatScore(entry.totalScore)} pts
                        </div>
                        <div className="text-xs">
                          avg {formatScore(entry.averageScore)}
                        </div>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
