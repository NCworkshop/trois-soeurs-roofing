import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { canManageUsers, canSeeMoney, canUseOffice, isRole, seesAllJobs } from "./roles";

describe("roles", () => {
  it("gives the patron the office, the money and every job", () => {
    assert.equal(canSeeMoney("ADMIN"), true);
    assert.equal(canManageUsers("ADMIN"), true);
    assert.equal(canUseOffice("ADMIN"), true);
    assert.equal(seesAllJobs("ADMIN"), true);
  });

  it("lets a foreman see every job and hides the money", () => {
    assert.equal(seesAllJobs("FOREMAN"), true);
    assert.equal(canSeeMoney("FOREMAN"), false);
    assert.equal(canManageUsers("FOREMAN"), false);
    assert.equal(canUseOffice("FOREMAN"), false);
  });

  it("limits an employee to assigned work", () => {
    assert.equal(seesAllJobs("EMPLOYEE"), false);
    assert.equal(canSeeMoney("EMPLOYEE"), false);
    assert.equal(canUseOffice("UNKNOWN"), false);
    assert.equal(isRole("EMPLOYEE"), true);
    assert.equal(isRole("patron"), false);
  });
});
