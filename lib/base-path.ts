/**
 * Public path prefix. The app is served at <railway-host>/roofer.
 * next.config imports BASE_PATH so next/link, next/image, and the
 * navigation helpers prefix every internal URL.
 * Call withBasePath only for URLs those helpers do not touch
 * (fetch, a raw anchor, or a hand-built asset path).
 */
export const BASE_PATH = "/roofer";

export function withBasePath(pathname: string): string {
  const slash = pathname.startsWith("/") ? pathname : `/${pathname}`;

  if (slash === "/") {
    return BASE_PATH;
  }

  return `${BASE_PATH}${slash}`;
}
