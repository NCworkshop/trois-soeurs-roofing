export function parseDecimal(raw: string): number | null {
  const cleaned = raw.trim().replace(/\s/g, "").replace(",", ".");

  if (!cleaned) return null;

  const value = Number(cleaned);
  return Number.isFinite(value) ? value : null;
}
