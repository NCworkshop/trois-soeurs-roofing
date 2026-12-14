import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseBuildingInsights } from "./parse";

const payload = {
  name: "buildings/example",
  center: { latitude: 45.5276, longitude: -73.5802 },
  imageryDate: { year: 2023, month: 8, day: 4 },
  imageryQuality: "HIGH",
  solarPotential: {
    wholeRoofStats: { areaMeters2: 80, groundAreaMeters2: 70 },
    roofSegmentStats: [
      {
        pitchDegrees: 30.2,
        azimuthDegrees: 180,
        stats: { areaMeters2: 50, groundAreaMeters2: 42 },
      },
      {
        pitchDegrees: 18,
        azimuthDegrees: 270,
        stats: { areaMeters2: 30, groundAreaMeters2: 28 },
      },
    ],
  },
};

describe("parseBuildingInsights", () => {
  it("reads segment area, pitch and azimuth", () => {
    const building = parseBuildingInsights(payload);

    assert.equal(building?.segments.length, 2);
    assert.equal(building?.segments[0]?.surfaceSqM, 50);
    assert.equal(building?.segments[0]?.planSqM, 42);
    assert.equal(building?.segments[0]?.pitchDegrees, 30.2);
    assert.equal(building?.segments[0]?.azimuthDegrees, 180);
    assert.equal(building?.imageryDate, "2023-08-04");
    assert.equal(building?.imageryQuality, "HIGH");
    assert.equal(building?.latitude, 45.5276);
    assert.equal(building?.wholeSurfaceSqM, 80);
  });

  it("keeps a whole-roof area when segments are missing", () => {
    const building = parseBuildingInsights({
      solarPotential: { wholeRoofStats: { areaMeters2: 40, groundAreaMeters2: 40 }, roofSegmentStats: [] },
    });

    assert.equal(building?.segments.length, 0);
    assert.equal(building?.wholeSurfaceSqM, 40);
  });

  it("rejects a body without a roof area", () => {
    assert.equal(parseBuildingInsights({ error: { code: 404 } }), null);
    assert.equal(parseBuildingInsights(null), null);
  });
});
