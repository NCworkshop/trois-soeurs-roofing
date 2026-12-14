/** Optional deep link. No measurement code lives in this repository. */
export function rooferCompagnonUrl(): string | null {
  const raw = process.env.ROOFER_COMPAGNON_URL?.trim();

  if (!raw) return null;

  try {
    const url = new URL(raw);

    if (url.protocol !== "https:" && url.protocol !== "http:") return null;

    return url.toString();
  } catch {
    return null;
  }
}
