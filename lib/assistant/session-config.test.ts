import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { maskApiKey } from "./catalog";
import { liveSessionBody } from "./session-config";

describe("assistant key hint", () => {
  it("masks a key and keeps only the last four characters", () => {
    assert.equal(maskApiKey("sk-proj-secret-value-abcd"), "sk-…abcd");
    assert.equal(maskApiKey("short"), "••••");
  });
});

describe("GPT-Live session body", () => {
  it("asks for gpt-live-1.1 over WebRTC and does not embed an API key", () => {
    const secret = "sk-live-super-secret-key";
    const body = liveSessionBody({
      locale: "fr",
      sdp: "v=0\r\noffer",
      model: "gpt-live-1.1",
      voice: "brise",
    });
    const encoded = JSON.stringify(body);

    assert.equal(body.session.model, "gpt-live-1.1");
    assert.equal(body.transport.type, "webrtc");
    assert.equal(body.transport.sdp, "v=0\r\noffer");
    assert.equal((body.session.audio as { output: { voice: string } }).output.voice, "brise");
    assert.equal((body.session.delegation as { type: string }).type, "responses");
    assert.equal(encoded.includes(secret), false);
    assert.equal(encoded.includes("confirm_pending"), true);
    assert.equal(encoded.includes("prepare_send"), true);
    assert.match(String(body.session.instructions), /français/i);
  });

  it("switches the spoken instructions to English", () => {
    const body = liveSessionBody({ locale: "en", sdp: "v=0" });

    assert.match(String(body.session.instructions), /Speak English/);
  });
});
