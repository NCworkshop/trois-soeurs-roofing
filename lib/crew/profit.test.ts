import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { jobProfit, quoteRevenue } from "./profit";

describe("profit", () => {
  it("uses the contract when it is set, otherwise the latest soumission", () => {
    const submissions = [
      { pretaxCents: 50_000, createdAt: new Date("2026-01-01T00:00:00.000Z") },
      { pretaxCents: 80_000, createdAt: new Date("2026-02-01T00:00:00.000Z") },
    ];

    assert.deepEqual(quoteRevenue({ contractCents: null, submissions }), { cents: 80_000, source: "quote" });
    assert.deepEqual(quoteRevenue({ contractCents: 120_000, submissions }), { cents: 120_000, source: "contract" });
    assert.deepEqual(quoteRevenue({ contractCents: null, submissions: [] }), { cents: 0, source: "none" });
  });

  it("subtracts labour and materials from the revenue", () => {
    const result = jobProfit({
      revenueCents: 100_000,
      estimatedHours: 8,
      now: new Date("2026-12-14T15:00:00.000Z"),
      punches: [
        {
          userId: "u1",
          name: "Léa",
          hourlyCostCents: 4_000,
          startedAt: new Date("2026-12-14T13:00:00.000Z"),
          endedAt: new Date("2026-12-14T15:00:00.000Z"),
        },
      ],
      materials: [{ quantity: 3, unitCostCents: 500 }],
    });

    assert.equal(result.labourCents, 8_000);
    assert.equal(result.materialCents, 1_500);
    assert.equal(result.marginCents, 90_500);
    assert.equal(result.marginPercent, 90.5);
    assert.equal(result.actualHours, 2);
    assert.equal(result.estimatedHours, 8);
  });

  it("counts an open punch up to now and flags a missing hourly cost", () => {
    const result = jobProfit({
      revenueCents: 0,
      estimatedHours: 0,
      now: new Date("2026-12-14T15:00:00.000Z"),
      punches: [
        {
          userId: "u1",
          name: "Léa",
          hourlyCostCents: 0,
          startedAt: new Date("2026-12-14T14:00:00.000Z"),
          endedAt: null,
        },
      ],
      materials: [],
    });

    assert.equal(result.actualHours, 1);
    assert.equal(result.labourCents, 0);
    assert.equal(result.marginPercent, null);
    assert.deepEqual(result.zeroRateNames, ["Léa"]);
  });
});
