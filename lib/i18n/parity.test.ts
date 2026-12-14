import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { en } from "./en";
import { fr } from "./fr";
import { translate } from "./translate";
import type { MessageKey } from "./types";

function paths(value: unknown, prefix = ""): string[] {
  if (typeof value === "string") return [prefix];

  if (value !== null && typeof value === "object") {
    return Object.entries(value).flatMap(([key, child]) => paths(child, prefix ? `${prefix}.${key}` : key));
  }

  return [];
}

describe("dictionaries", () => {
  it("uses the same keys in English and French", () => {
    assert.deepEqual(paths(en).sort(), paths(fr).sort());
  });

  it("does not fall through to French when the locale is English", () => {
    assert.notEqual(translate("en", "login.title"), translate("fr", "login.title"));
    assert.equal(translate("en", "login.title"), "Sign in");
    assert.throws(() => translate("en", "missing.key" as MessageKey), /Missing message \(en\)/);
    assert.throws(() => translate("fr", "missing.key" as MessageKey), /Missing message \(fr\)/);
  });
});
