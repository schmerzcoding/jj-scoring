/** True for the last competitive round: no one advances after this. */
export function isFinalRoundName(name: string | null | undefined): boolean {
  const normalized = name?.trim().toLowerCase() ?? "";
  return normalized === "final" || normalized === "finals";
}
