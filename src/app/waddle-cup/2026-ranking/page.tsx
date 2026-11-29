import type { Metadata } from "next";
import { WaddleCupRanking } from "@/components/waddle-cup/waddle-cup-ranking";
import { fetchWaddleCup2026Ranking } from "@/lib/waddle-cup-ranking";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "2026 Ranking · The Waddle Cup",
  description: "Finalists, podium, and full ranking for The Waddle Cup 2026.",
};

export default async function WaddleCup2026RankingPage() {
  const ranking = await fetchWaddleCup2026Ranking();
  return <WaddleCupRanking ranking={ranking} />;
}
