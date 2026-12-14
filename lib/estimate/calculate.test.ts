import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { calculateEstimate, daysFromLines, priceLines, type EstimateInput } from "./calculate";
import { pitchFactor, polygonPlanAreaSqM, riseFromDegrees } from "./geometry";
import { defaultPricing, type PricingSettings } from "./pricing";

function input(overrides: Partial<EstimateInput> = {}): EstimateInput {
  return {
    source: "manual",
    planAreaSqFt: 2000,
    solarSurfaceSqFt: 0,
    suggestedPitchRise: 6,
    pitchRise: 6,
    faces: 2,
    material: "shingle",
    tearOffLayers: 1,
    storeys: 1,
    chimneys: 0,
    skylights: 0,
    vents: 0,
    dripEdge: true,
    ventilation: false,
    container: true,
    permit: false,
    ...overrides,
  };
}

describe("pitch", () => {
  it("keeps a flat roof at a factor of 1", () => {
    assert.equal(pitchFactor(0), 1);
  });

  it("uses √2 at 12/12", () => {
    assert.ok(Math.abs(pitchFactor(12) - Math.SQRT2) < 1e-12);
  });

  it("turns 30 degrees into 6.9/12", () => {
    assert.equal(riseFromDegrees(30), 6.9);
  });
});

describe("polygon area", () => {
  it("measures a 0.001 degree square at the equator", () => {
    const ring: Array<[number, number]> = [
      [0, 0],
      [0.001, 0],
      [0.001, 0.001],
      [0, 0.001],
    ];
    const side = 0.001 * 111_320;
    assert.ok(Math.abs(polygonPlanAreaSqM(ring) - side * side) < 1);
  });
});

describe("calculateEstimate", () => {
  const pricing = defaultPricing;

  it("pitch-adjusts a manual plan area and adds moderate waste", () => {
    const result = calculateEstimate(input(), pricing);
    const factor = Math.sqrt(1 + (6 / 12) ** 2);
    const surface = 2000 * factor;
    const squares = surface / 100;

    assert.equal(result.summary.complexity, "moderate");
    assert.equal(result.summary.wastePercent, 15);
    assert.ok(Math.abs(result.summary.surfaceAreaSqFt - surface) < 1e-6);
    assert.ok(Math.abs(result.summary.squares - squares) < 1e-6);
    assert.ok(Math.abs(result.summary.squaresWithWaste - squares * 1.15) < 1e-6);
  });

  it("orders shingle bundles from squares plus waste", () => {
    const result = calculateEstimate(input(), pricing);
    const bundles = result.lines.find((entry) => entry.code === "shingles");
    const expected = Math.ceil(result.summary.squaresWithWaste * pricing.bundlesPerSquare);

    assert.equal(bundles?.quantity, expected);
    assert.equal(bundles?.unitPriceCents, pricing.shingleBundleCents);
    assert.equal(bundles?.amountCents, expected * pricing.shingleBundleCents);
  });

  it("scales labour by pitch and storeys, then rounds days up to a half day", () => {
    const result = calculateEstimate(input({ storeys: 2, pitchRise: 10, suggestedPitchRise: 10 }), pricing);
    const factor = Math.sqrt(1 + (10 / 12) ** 2);
    const squares = (2000 * factor) / 100;
    const pitchM = pricing.pitchMultipliers.upTo12;
    const storeyM = pricing.storeyMultipliers.two;
    const install = Math.round(squares * pricing.hoursPerSquare.shingle * pitchM * storeyM * 100) / 100;
    const tearoff = Math.round(squares * pricing.tearOffHoursPerSquarePerLayer * pitchM * storeyM * 100) / 100;

    assert.equal(result.summary.installHours, install);
    assert.equal(result.summary.tearOffHours, tearoff);
    assert.equal(result.summary.complexity, "moderate");
    assert.ok(result.summary.days >= 0.5);
    assert.equal(result.summary.days * 2, Math.round(result.summary.days * 2));
  });

  it("keeps the Solar surface when the confirmed pitch does not change", () => {
    const result = calculateEstimate(
      input({
        source: "solar",
        planAreaSqFt: 1000,
        solarSurfaceSqFt: 1300,
        suggestedPitchRise: 6,
        pitchRise: 6,
        faces: 4,
      }),
      pricing,
    );

    assert.equal(result.summary.surfaceAreaSqFt, 1300);
    assert.equal(result.summary.planAreaSqFt, 1000);
  });

  it("recomputes the surface from the plan when the roofer changes the pitch", () => {
    const result = calculateEstimate(
      input({
        source: "solar",
        planAreaSqFt: 1000,
        solarSurfaceSqFt: 1300,
        suggestedPitchRise: 6,
        pitchRise: 8,
      }),
      pricing,
    );

    assert.ok(Math.abs(result.summary.surfaceAreaSqFt - 1000 * pitchFactor(8)) < 1e-6);
  });

  it("drops tear-off, disposal and the container when they are not selected", () => {
    const result = calculateEstimate(input({ tearOffLayers: 0, container: false, permit: true }), pricing);
    const codes = result.lines.map((entry) => entry.code);

    assert.equal(codes.includes("tearoff"), false);
    assert.equal(codes.includes("disposal"), false);
    assert.equal(codes.includes("container"), false);
    assert.equal(codes.includes("permit"), true);
    assert.equal(codes.includes("travel"), true);
  });

  it("uses elastomer rolls instead of shingle bundles", () => {
    const result = calculateEstimate(input({ material: "elastomer", faces: 1, pitchRise: 0.25, suggestedPitchRise: 0.25 }), pricing);
    const codes = result.lines.map((entry) => entry.code);

    assert.equal(codes.includes("shingles"), false);
    assert.equal(codes.includes("elastomerBase"), true);
    assert.equal(codes.includes("elastomerCap"), true);
    assert.equal(result.summary.complexity, "simple");
  });

  it("adds margin, then TPS and TVQ on the pre-tax amount", () => {
    const priced = priceLines(
      [{ code: "travel", quantity: 1, unitPriceCents: 10_000, amountCents: 0 }],
      20,
    );

    assert.equal(priced.directCents, 10_000);
    assert.equal(priced.marginCents, 2_000);
    assert.equal(priced.pretaxCents, 12_000);
    assert.equal(priced.tpsCents, 600);
    assert.equal(priced.tvqCents, Math.round(12_000 * 0.09975));
    assert.equal(priced.totalCents, priced.pretaxCents + priced.tpsCents + priced.tvqCents);
    assert.notEqual(priced.tvqCents, Math.round((priced.pretaxCents + priced.tpsCents) * 0.09975));
  });

  it("reprices an edited line without compounding the taxes", () => {
    const priced = priceLines(
      [{ code: "shingles", quantity: 2, unitPriceCents: 5_000, amountCents: 1 }],
      0,
    );

    assert.equal(priced.lines[0]?.amountCents, 10_000);
    assert.equal(priced.pretaxCents, 10_000);
    assert.equal(priced.tpsCents, 500);
    assert.equal(priced.tvqCents, 998);
    assert.equal(priced.totalCents, 11_498);
  });

  it("follows edited labour hours when recounting days", () => {
    const result = calculateEstimate(input(), pricing);
    const edited = result.lines.map((entry) =>
      entry.code === "install" ? { ...entry, quantity: 24 } : entry.code === "tearoff" ? { ...entry, quantity: 0 } : entry,
    );

    assert.equal(daysFromLines(edited, result.summary), 1);
  });

  it("rejects a zero area", () => {
    assert.throws(() => calculateEstimate(input({ planAreaSqFt: 0 }), pricing));
  });

  it("reads a custom waste percent", () => {
    const custom: PricingSettings = {
      ...pricing,
      wastePercent: { ...pricing.wastePercent, moderate: 5 },
    };
    const result = calculateEstimate(input(), custom);

    assert.equal(result.summary.wastePercent, 5);
  });
});
