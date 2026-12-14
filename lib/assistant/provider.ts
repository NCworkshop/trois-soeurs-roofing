import type { AssistantLocale } from "./session-config";
import type { AssistantVoice, LiveModel } from "./catalog";

/**
 * A speech provider. OpenAI GPT-Live is the only implementation.
 * Another provider (for example Grok Voice) can implement the same exchange later.
 */
export type VoiceSessionRequest = {
  sdp: string;
  model: LiveModel;
  voice: AssistantVoice;
  responsesModel: string;
  locale: AssistantLocale;
  role: string;
};

export type VoiceSessionResult = { ok: true; sdp: string; sessionId: string } | { ok: false; status: number };

export interface VoiceSessionProvider {
  readonly id: "openai";
  createSession(input: VoiceSessionRequest & { apiKey: string }): Promise<VoiceSessionResult>;
  testKey(apiKey: string): Promise<"ok" | "auth" | "network">;
}
