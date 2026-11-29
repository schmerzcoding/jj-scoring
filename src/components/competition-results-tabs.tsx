"use client";

import { useState } from "react";
import { Leaderboard } from "@/components/leaderboard";
import { isFinalRoundName } from "@/lib/rounds";
import { cn } from "@/lib/utils";
import type { LeaderboardEntry } from "@/lib/leaderboard";
import type { Round } from "@/types/database";

type ResultBoard = {
  round: Pick<Round, "id" | "name" | "scoring_format" | "status">;
  entries: LeaderboardEntry[];
};

export function CompetitionResultsTabs({ boards }: { boards: ResultBoard[] }) {
  const defaultId = boards[boards.length - 1]?.round.id ?? boards[0]?.round.id;
  const [activeId, setActiveId] = useState(defaultId);
  const active = boards.find((board) => board.round.id === activeId) ?? boards[0];

  if (!active) return null;

  return (
    <div className="space-y-4">
      <div
        role="tablist"
        aria-label="Round results"
        className="flex gap-2 overflow-x-auto pb-1"
      >
        {boards.map((board) => {
          const selected = board.round.id === active.round.id;
          return (
            <button
              key={board.round.id}
              type="button"
              role="tab"
              aria-selected={selected}
              className={cn(
                "shrink-0 rounded-full px-4 py-2 text-sm font-medium transition-colors",
                selected
                  ? "bg-brand-700 text-white shadow-md shadow-black/30"
                  : "border border-border bg-surface-overlay text-white/80 hover:bg-surface-hover hover:text-white"
              )}
              onClick={() => setActiveId(board.round.id)}
            >
              {board.round.name}
            </button>
          );
        })}
      </div>

      <div role="tabpanel">
        <Leaderboard
          title={active.round.name}
          entries={active.entries}
          showAdvanced={!isFinalRoundName(active.round.name)}
          scoringFormat={active.round.scoring_format ?? "placement"}
          roundName={active.round.name}
        />
      </div>
    </div>
  );
}
