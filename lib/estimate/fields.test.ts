import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { pricingFields, pricingFromForm } from "./fields";
import { defaultPricing, readPricingPath } from "./pricing";

function formWithDefaults(overrides: Record<string, string> = {}): FormData {
  const form = new FormData();

  for (const field of pricingFields) {
    const stored = readPricingPath(defaultPricing, field.path);
    form.set(`pricing.${field.path}`, overrides[field.path] ?? String(field.money ? stored / 100 : stored));
  }

  return form;
}

function leaves(value: unknown, prefix = ""): string[] {
  if (typeof value === "number") return [prefix];

  if (value !== null && typeof value === "object") {
    return Object.entries(value).flatMap(([key, child]) => leaves(child, prefix ? `${prefix}.${key}` : key));
  }

  return [];
}

describe("pricingFromForm", () => {
  it("edits every stored rate", () => {
    assert.deepEqual(
      pricingFields.map((field) => field.path).sort(),
      leaves(defaultPricing).sort(),
    );
  });

  it("stores a dollar amount as cents", () => {
    const pricing = pricingFromForm(formWithDefaults({ hourlyRateCents: "75,50" }));

    assert.equal(pricing?.hourlyRateCents, 7550);
  });

  it("rejects a negative price", () => {
    assert.equal(pricingFromForm(formWithDefaults({ shingleBundleCents: "-1" })), null);
  });

  it("rejects a zero roll coverage", () => {
    assert.equal(pricingFromForm(formWithDefaults({ underlaymentSqFtPerRoll: "0" })), null);
  });
});
