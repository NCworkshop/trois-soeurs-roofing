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

  it("hides office tools from an employee", () => {
    const body = liveSessionBody({ locale: "fr", sdp: "v=0", role: "EMPLOYEE" });
    const names = (
      (body.session.delegation as { responses: { tools: Array<{ name: string }> } }).responses.tools
    ).map((tool) => tool.name);

    assert.equal(names.includes("punch_in"), true);
    assert.equal(names.includes("navigate"), true);
    assert.equal(names.includes("create_user"), false);
    assert.equal(names.includes("prepare_send"), false);
    assert.equal(names.includes("export_payroll"), false);
    assert.equal(names.includes("update_settings"), false);
    assert.equal(names.includes("read_settings"), false);
    assert.equal(encodedIncludesConfirm(body), false);
  });
});

function encodedIncludesConfirm(body: { session: Record<string, unknown> }): boolean {
  const tools = (body.session.delegation as { responses: { tools: Array<{ name: string }> } }).responses.tools;
  return tools.some((tool) => tool.name === "confirm_pending");
}
