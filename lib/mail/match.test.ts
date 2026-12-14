import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { matchClientId, matchJobId, normalizeAddress, splitAddresses } from "./match";

const clients = [
  { id: "gagnon", email: "Marie-Eve.Gagnon@Example.com" },
  { id: "roy", email: "jean-philippe.roy@example.com" },
];

describe("address matching", () => {
  it("reads an address out of a display name", () => {
    assert.equal(normalizeAddress("  Marie-Ève <Marie-Eve.Gagnon@Example.com> "), "marie-eve.gagnon@example.com");
    assert.equal(normalizeAddress("pas une adresse"), "");
  });

  it("splits several recipients", () => {
    assert.deepEqual(splitAddresses("A <a@b.co>, c@d.co; a@b.co"), ["a@b.co", "c@d.co"]);
  });

  it("matches the client on From or To, ignoring case", () => {
    assert.equal(
      matchClientId({ from: "Marie-Eve.Gagnon@example.com", to: ["couvreur@toiture.co"] }, clients),
      "gagnon",
    );
    assert.equal(
      matchClientId({ from: "Couvreur <couvreur@toiture.co>", to: ["Jean-Philippe.Roy@example.com"] }, clients),
      "roy",
    );
    assert.equal(matchClientId({ from: "inconnu@example.com", to: ["autre@example.com"] }, clients), null);
  });

  it("keeps the chantier updated most recently", () => {
    const jobs = [
      { id: "old", clientId: "gagnon", updatedAt: 10 },
      { id: "new", clientId: "gagnon", updatedAt: 50 },
      { id: "other", clientId: "roy", updatedAt: 90 },
    ];

    assert.equal(matchJobId("gagnon", jobs), "new");
    assert.equal(matchJobId(null, jobs), null);
    assert.equal(matchJobId("absent", jobs), null);
  });
});
