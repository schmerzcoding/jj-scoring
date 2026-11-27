export function formatCompetitorNumber(
  value: number | null | undefined
): string | null {
  if (value == null || !Number.isFinite(value) || value < 1) return null;
  return value < 100 ? String(value).padStart(2, "0") : String(value);
}

export function competitorDisplayName(
  name: string,
  competitorNumber?: number | null
): string {
  const formatted = formatCompetitorNumber(competitorNumber);
  return formatted ? `${formatted} · ${name}` : name;
}

export function sortByCompetitorNumber<
  T extends {
    competitor_number?: number | null;
    display_name?: string | null;
    profile?: { full_name?: string | null } | null;
  },
>(rows: T[]): T[] {
  return [...rows].sort((a, b) => {
    const aNumber = a.competitor_number ?? null;
    const bNumber = b.competitor_number ?? null;
    if (aNumber == null && bNumber == null) {
      const aName = a.display_name ?? a.profile?.full_name ?? "";
      const bName = b.display_name ?? b.profile?.full_name ?? "";
      return aName.localeCompare(bName);
    }
    if (aNumber == null) return 1;
    if (bNumber == null) return -1;
    return aNumber - bNumber;
  });
}
