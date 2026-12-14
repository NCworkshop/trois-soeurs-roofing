import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { nearBottom, shouldAutoScroll } from "./scroll";

describe("assistant transcript scroll", () => {
  it("treats the last screenful as the bottom", () => {
    assert.equal(nearBottom(100, 200, 80), true);
    assert.equal(nearBottom(0, 400, 80), false);
  });

  it("follows new assistant text only when the reader is already at the bottom", () => {
    assert.equal(shouldAutoScroll({ nearBottom: true, latestRole: "assistant" }), true);
    assert.equal(shouldAutoScroll({ nearBottom: false, latestRole: "assistant" }), false);
    assert.equal(shouldAutoScroll({ nearBottom: false, latestRole: null }), false);
  });

  it("always follows a message the user just sent", () => {
    assert.equal(shouldAutoScroll({ nearBottom: false, latestRole: "user" }), true);
  });
});
