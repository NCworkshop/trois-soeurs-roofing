import type { fr } from "./fr";

export type StringTree<T> = {
  [K in keyof T]: T[K] extends string ? string : StringTree<T[K]>;
};

export type MessageTree = StringTree<typeof fr>;

type LeafPaths<T, Prefix extends string = ""> = {
  [K in keyof T & string]: T[K] extends string ? `${Prefix}${K}` : LeafPaths<T[K], `${Prefix}${K}.`>;
}[keyof T & string];

export type MessageKey = LeafPaths<typeof fr>;

export type Translator = (key: MessageKey, vars?: Record<string, string | number>) => string;
