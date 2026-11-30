import Image from "next/image";
import { UserAvatar } from "@/components/avatar-upload";
import { EmptyState } from "@/components/ui/empty-state";
import { ButtonLink } from "@/components/ui/button";
import { BRAND_ASSETS } from "@/lib/brand";
import { waddleCupEventPath } from "@/lib/waddle-cup";
import type { WaddleCupRankedDancer, WaddleCupRanking } from "@/lib/waddle-cup-ranking";
import { cn } from "@/lib/utils";

function placeLabel(rank: number): string {
  if (rank === 1) return "1st";
  if (rank === 2) return "2nd";
  if (rank === 3) return "3rd";
  if (rank === 4) return "4th";
  return `${rank}th`;
}

function podiumRing(rank: number): string {
  if (rank === 1) {
    return "ring-4 ring-amber-300 shadow-lg shadow-amber-900/40";
  }
  if (rank === 2) {
    return "ring-4 ring-zinc-200 shadow-lg shadow-zinc-900/40";
  }
  if (rank === 3) {
    return "ring-4 ring-amber-700 shadow-lg shadow-orange-950/40";
  }
  return "ring-2 ring-brand-700/80";
}

function PodiumCard({
  dancer,
  size,
}: {
  dancer: WaddleCupRankedDancer;
  size: "xl" | "lg" | "md";
}) {
  return (
    <div
      className={cn(
        "waddle-cup-ranking__podium-card",
        dancer.overallRank === 1 && "waddle-cup-ranking__podium-card--gold",
        dancer.overallRank === 2 && "waddle-cup-ranking__podium-card--silver",
        dancer.overallRank === 3 && "waddle-cup-ranking__podium-card--bronze"
      )}
    >
      <UserAvatar
        name={dancer.name}
        avatarUrl={dancer.avatarUrl}
        size={size}
        className={podiumRing(dancer.overallRank)}
      />
      <p className="waddle-cup-ranking__place">{placeLabel(dancer.overallRank)}</p>
      <p className="waddle-cup-ranking__name">{dancer.name}</p>
    </div>
  );
}

function RoleResults({
  label,
  dancers,
}: {
  label: string;
  dancers: WaddleCupRankedDancer[];
}) {
  const first = dancers.find((dancer) => dancer.overallRank === 1);
  const second = dancers.find((dancer) => dancer.overallRank === 2);
  const third = dancers.find((dancer) => dancer.overallRank === 3);
  const fourth = dancers.find((dancer) => dancer.overallRank === 4);

  return (
    <section className="waddle-cup-ranking__role" aria-label={label}>
      <h2 className="waddle-cup-ranking__role-title">{label}</h2>

      {dancers.length === 0 ? (
        <EmptyState title="No results yet." compact />
      ) : (
        <>
          <div className="waddle-cup-ranking__podium">
            {second && (
              <div className="waddle-cup-ranking__step waddle-cup-ranking__step--2">
                <PodiumCard dancer={second} size="lg" />
              </div>
            )}
            {first && (
              <div className="waddle-cup-ranking__step waddle-cup-ranking__step--1">
                <PodiumCard dancer={first} size="xl" />
              </div>
            )}
            {third && (
              <div className="waddle-cup-ranking__step waddle-cup-ranking__step--3">
                <PodiumCard dancer={third} size="lg" />
              </div>
            )}
          </div>

          {fourth && (
            <div className="waddle-cup-ranking__fourth">
              <PodiumCard dancer={fourth} size="md" />
            </div>
          )}
        </>
      )}
    </section>
  );
}

function FullList({
  label,
  dancers,
}: {
  label: string;
  dancers: WaddleCupRankedDancer[];
}) {
  return (
    <div className="waddle-cup-ranking__list-col">
      <h3 className="waddle-cup-ranking__list-title">{label}</h3>
      <ol className="waddle-cup-ranking__list">
        {dancers.map((dancer) => (
          <li key={dancer.registrationId} className="waddle-cup-ranking__list-item">
            <span className="waddle-cup-ranking__list-rank">
              {dancer.overallRank}
            </span>
            <UserAvatar
              name={dancer.name}
              avatarUrl={dancer.avatarUrl}
              size="sm"
            />
            <span className="waddle-cup-ranking__list-name">{dancer.name}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function WaddleCupRanking({ ranking }: { ranking: WaddleCupRanking | null }) {
  return (
    <div className="waddle-cup-ranking">
      <header className="waddle-cup-ranking__header">
        <Image
          src={BRAND_ASSETS.waddleCupImage}
          alt="The Waddle Cup"
          width={1200}
          height={425}
          className="waddle-cup-ranking__logo"
          priority
        />
        <p className="waddle-cup-ranking__eyebrow">2026 Ranking</p>
      </header>

      {!ranking ? (
        <EmptyState title="Results will appear here after The Waddle Cup." />
      ) : (
        <>
          <div className="waddle-cup-ranking__finalists">
            <RoleResults label="Leaders" dancers={ranking.leaders} />
            <RoleResults label="Followers" dancers={ranking.followers} />
          </div>

          <section className="waddle-cup-ranking__full" aria-labelledby="full-ranking-heading">
            <h2 id="full-ranking-heading" className="waddle-cup-ranking__full-title">
              Full ranking
            </h2>
            <div className="waddle-cup-ranking__lists">
              <FullList label="Leaders" dancers={ranking.leaders} />
              <FullList label="Followers" dancers={ranking.followers} />
            </div>
          </section>

          <section className="waddle-cup-ranking__breakdown" aria-labelledby="scoreboard-breakdown-heading">
            <h2 id="scoreboard-breakdown-heading" className="waddle-cup-ranking__breakdown-title">
              Full Scoreboard Breakdown
            </h2>
            <p className="waddle-cup-ranking__breakdown-copy">
              See every round in detail — judge placements, Yes/No votes, and how
              each dancer moved from prelims through the final.
            </p>
            <ButtonLink
              href={`${waddleCupEventPath(ranking.competitionId)}#results`}
              size="md"
            >
              View scoreboard
            </ButtonLink>
          </section>
        </>
      )}
    </div>
  );
}
