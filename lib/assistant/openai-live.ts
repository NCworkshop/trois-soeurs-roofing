import "server-only";

import type { VoiceSessionProvider, VoiceSessionRequest, VoiceSessionResult } from "./provider";
import { liveSessionBody } from "./session-config";

const LIVE_SESSIONS_URL = "https://api.openai.com/v1/live/sessions";

/**
 * OpenAI GPT-Live adapter.
 * The browser SDP offer is exchanged here. The API key is only an Authorization header.
 * Docs: https://developers.openai.com/api/docs/guides/voice-webrtc
 */
export async function createOpenAiLiveSession(input: VoiceSessionRequest & { apiKey: string }): Promise<VoiceSessionResult> {
  const body = liveSessionBody(input);
  let response: Response;

  try {
    response = await fetch(LIVE_SESSIONS_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${input.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    return { ok: false, status: 0 };
  }

  if (!response.ok) {
    return { ok: false, status: response.status };
  }

  try {
    const payload = (await response.json()) as {
      session?: { id?: string };
      transport?: { sdp?: string };
    };
    const sdp = payload.transport?.sdp;
    const sessionId = payload.session?.id;

    if (!sdp || !sessionId) return { ok: false, status: response.status };

    return { ok: true, sdp, sessionId };
  } catch {
    return { ok: false, status: response.status };
  }
}

/** Server-side check that a key is accepted. The key is not logged. */
export async function testOpenAiKey(apiKey: string): Promise<"ok" | "auth" | "network"> {
  try {
    const response = await fetch("https://api.openai.com/v1/models", {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(10_000),
    });

    if (response.status === 401 || response.status === 403) return "auth";
    if (!response.ok) return "network";

    return "ok";
  } catch {
    return "network";
  }
}

export const openAiVoiceProvider: VoiceSessionProvider = {
  id: "openai",
  createSession: createOpenAiLiveSession,
  testKey: testOpenAiKey,
};
