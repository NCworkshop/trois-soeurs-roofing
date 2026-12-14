import { fr } from "./fr";

export const locale = "fr" as const;
export const htmlLang = "fr-CA" as const;
export const messages = fr;

type LeafPaths<T, Prefix extends string = ""> = {
  [K in keyof T & string]: T[K] extends string
    ? `${Prefix}${K}`
    : LeafPaths<T[K], `${Prefix}${K}.`>;
}[keyof T & string];

export type MessageKey = LeafPaths<typeof fr>;

function read(path: string): string {
  const value = path.split(".").reduce<unknown>((node, key) => {
    if (node !== null && typeof node === "object" && key in node) {
      return (node as Record<string, unknown>)[key];
    }

    return undefined;
  }, messages);

  if (typeof value !== "string") {
    throw new Error(`Chaîne absente du dictionnaire fr : ${path}`);
  }

  return value;
}

export function t(key: MessageKey, vars?: Record<string, string | number>): string {
  const value = read(key);

  if (!vars) {
    return value;
  }

  return value.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in vars ? String(vars[name]) : match,
  );
}
