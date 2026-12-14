/** Documented GPT-Live model ids. https://developers.openai.com/api/docs/models/gpt-live-1.1 */
export const LIVE_MODELS = ["gpt-live-1.1", "gpt-live-1"] as const;
export type LiveModel = (typeof LIVE_MODELS)[number];

export const DEFAULT_LIVE_MODEL: LiveModel = "gpt-live-1.1";

/**
 * Voices documented for GPT-Live.
 * https://developers.openai.com/api/docs/guides/live-conversations
 * `brise` is French. The API's own default voice is `marin`.
 */
export const VOICES = ["brise", "sillage", "marin", "gleam", "willow"] as const;
export type AssistantVoice = (typeof VOICES)[number];

export const DEFAULT_VOICE: AssistantVoice = "brise";

/** Responses model used in the official GPT-Live WebRTC quickstart. */
export const DEFAULT_RESPONSES_MODEL = "gpt-5.6-terra";

export const MUTATING_TOOLS = ["prepare_quote", "prepare_adjustment", "prepare_send"] as const;

export function isLiveModel(value: string): value is LiveModel {
  return (LIVE_MODELS as readonly string[]).includes(value);
}

export function isVoice(value: string): value is AssistantVoice {
  return (VOICES as readonly string[]).includes(value);
}

export function maskApiKey(key: string): string {
  const trimmed = key.trim();
  const last4 = trimmed.slice(-4);

  if (trimmed.length < 8) return "••••";

  return `sk-…${last4}`;
}

export function validResponsesModel(value: string): boolean {
  return /^[a-zA-Z0-9._-]{1,64}$/.test(value);
}
