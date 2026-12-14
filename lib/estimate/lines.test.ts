import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { calculateEstimate, MATERIALS, type EstimateInput } from "./calculate";
import { lineCopy } from "./lines";
import { defaultPricing } from "./pricing";

const base: EstimateInput = {
  source: "manual",
  planAreaSqFt: 1800,
  solarSurfaceSqFt: 0,
  suggestedPitchRise: 6,
  pitchRise: 6,
  faces: 4,
  material: "shingle",
  tearOffLayers: 2,
  storeys: 2,
  chimneys: 1,
  skylights: 1,
  vents: 2,
  dripEdge: true,
  ventilation: true,
  container: true,
  permit: true,
};

describe("line copy", () => {
  it("names every line the calculator can emit", () => {
    const codes = new Set<string>();

    for (const material of MATERIALS) {
      const result = calculateEstimate({ ...base, material }, defaultPricing);

      for (const entry of result.lines) codes.add(entry.code);
    }

    for (const code of codes) {
      assert.equal(code in lineCopy, true, code);
    }
  });
});
