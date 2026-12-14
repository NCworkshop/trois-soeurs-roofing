import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { measureRoof, type FetchLike } from "./measure";

function jsonResponse(status: number, body: unknown): { ok: boolean; status: number; json: () => Promise<unknown> } {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

describe("measureRoof", () => {
  it("does not call Google when the key is missing", async () => {
    let called = false;
    const fetchImpl: FetchLike = async () => {
      called = true;
      return jsonResponse(500, {});
    };
    const result = await measureRoof({
      address: "1842 avenue du Mont-Royal Est, Montréal",
      latitude: 45.5,
      longitude: -73.5,
      apiKey: null,
      fetchImpl,
    });

    assert.equal(called, false);
    assert.equal(result.failure, "noKey");
    assert.equal(result.latitude, 45.5);
    assert.equal(result.building, null);
  });

  it("geocodes, then reads the closest building", async () => {
    const seen: string[] = [];
    const fetchImpl: FetchLike = async (input) => {
      seen.push(input);

      if (input.includes("geocode")) {
        return jsonResponse(200, { status: "OK", results: [{ geometry: { location: { lat: 45.53, lng: -73.58 } } }] });
      }

      assert.equal(input.includes("key=secret-key"), true);
      return jsonResponse(200, {
        center: { latitude: 45.53, longitude: -73.58 },
        imageryQuality: "MEDIUM",
        solarPotential: {
          roofSegmentStats: [{ pitchDegrees: 22, azimuthDegrees: 90, stats: { areaMeters2: 60, groundAreaMeters2: 55 } }],
        },
      });
    };
    const result = await measureRoof({
      address: "1842 avenue du Mont-Royal Est, Montréal, H2H 1J6, Canada",
      latitude: null,
      longitude: null,
      apiKey: "secret-key",
      fetchImpl,
    });

    assert.equal(seen.length, 2);
    assert.equal(result.failure, null);
    assert.equal(result.building?.segments[0]?.surfaceSqM, 60);
    assert.equal(result.latitude, 45.53);
  });

  it("reports missing coverage without dropping the coordinates", async () => {
    const fetchImpl: FetchLike = async () => jsonResponse(404, { error: { status: "NOT_FOUND" } });
    const result = await measureRoof({
      address: "quelque part",
      latitude: 45.1,
      longitude: -73.2,
      apiKey: "secret-key",
      fetchImpl,
    });

    assert.equal(result.failure, "noCoverage");
    assert.equal(result.latitude, 45.1);
    assert.equal(result.building, null);
  });

  it("reports a denied key separately from a generic error", async () => {
    const denied = await measureRoof({
      address: "quelque part",
      latitude: 45,
      longitude: -73,
      apiKey: "secret-key",
      fetchImpl: async () => jsonResponse(403, {}),
    });
    const broken = await measureRoof({
      address: "quelque part",
      latitude: 45,
      longitude: -73,
      apiKey: "secret-key",
      fetchImpl: async () => {
        throw new Error("network");
      },
    });

    assert.equal(denied.failure, "denied");
    assert.equal(broken.failure, "apiError");
    assert.equal(broken.latitude, 45);
  });
});
