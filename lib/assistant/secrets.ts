import "server-only";

import { decryptSecret, encryptSecret } from "@/lib/mail/crypto";
import { prisma } from "@/lib/prisma";
import { DEFAULT_LIVE_MODEL, DEFAULT_RESPONSES_MODEL, DEFAULT_VOICE, isLiveModel, isVoice, maskApiKey, validResponsesModel } from "./catalog";

export function aiEncryptionSecret(): string {
  return process.env.AI_KEY_ENCRYPTION_KEY?.trim() || process.env.EMAIL_ENCRYPTION_KEY?.trim() || "";
}

export type ResolvedKey = {
  key: string;
  source: "account" | "env";
  hint: string;
};

export async function getAiSettings() {
  return prisma.aiSettings.upsert({
    where: { id: "default" },
    create: { id: "default" },
    update: {},
  });
}

export async function resolveApiKey(): Promise<ResolvedKey | null> {
  const row = await getAiSettings();
  const secret = aiEncryptionSecret();

  if (row.apiKeyEnc && secret) {
    try {
      return { key: decryptSecret(row.apiKeyEnc, secret), source: "account", hint: row.keyHint || "sk-…" };
    } catch {
      // Fall through to the server key when the stored ciphertext cannot be opened.
    }
  }

  const envKey = process.env.OPENAI_API_KEY?.trim();

  if (envKey) return { key: envKey, source: "env", hint: maskApiKey(envKey) };

  return null;
}

export async function saveApiKey(apiKey: string): Promise<{ ok: true; hint: string } | { ok: false; reason: "encryption" | "format" }> {
  const trimmed = apiKey.trim();

  if (!trimmed.startsWith("sk-") || trimmed.length < 20 || trimmed.length > 300) return { ok: false, reason: "format" };

  const secret = aiEncryptionSecret();

  if (!secret) return { ok: false, reason: "encryption" };

  const hint = maskApiKey(trimmed);

  await prisma.aiSettings.upsert({
    where: { id: "default" },
    create: { id: "default", apiKeyEnc: encryptSecret(trimmed, secret), keyHint: hint },
    update: { apiKeyEnc: encryptSecret(trimmed, secret), keyHint: hint },
  });

  return { ok: true, hint };
}

export async function clearApiKey(): Promise<void> {
  await prisma.aiSettings.upsert({
    where: { id: "default" },
    create: { id: "default" },
    update: { apiKeyEnc: "", keyHint: "" },
  });
}

export async function assistantPreferences(): Promise<{
  model: string;
  voice: string;
  responsesModel: string;
  storeTranscripts: boolean;
  hint: string;
  source: "account" | "env" | "none";
  canStoreKey: boolean;
}> {
  const row = await getAiSettings();
  const resolved = await resolveApiKey();

  return {
    model: isLiveModel(row.model) ? row.model : DEFAULT_LIVE_MODEL,
    voice: isVoice(row.voice) ? row.voice : DEFAULT_VOICE,
    responsesModel: validResponsesModel(row.responsesModel) ? row.responsesModel : DEFAULT_RESPONSES_MODEL,
    storeTranscripts: row.storeTranscripts,
    hint: resolved?.hint ?? "",
    source: resolved?.source ?? "none",
    canStoreKey: Boolean(aiEncryptionSecret()),
  };
}

export async function savePreferences(input: {
  model: string;
  voice: string;
  responsesModel: string;
  storeTranscripts: boolean;
}): Promise<boolean> {
  if (!isLiveModel(input.model) || !isVoice(input.voice) || !validResponsesModel(input.responsesModel)) return false;

  await prisma.aiSettings.upsert({
    where: { id: "default" },
    create: {
      id: "default",
      model: input.model,
      voice: input.voice,
      responsesModel: input.responsesModel,
      storeTranscripts: input.storeTranscripts,
    },
    update: {
      model: input.model,
      voice: input.voice,
      responsesModel: input.responsesModel,
      storeTranscripts: input.storeTranscripts,
    },
  });

  return true;
}
