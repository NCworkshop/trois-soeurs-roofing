"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/access";
import { openAiVoiceProvider } from "@/lib/assistant/openai-live";
import { clearApiKey, resolveApiKey, saveApiKey, savePreferences } from "@/lib/assistant/secrets";
import type { MessageKey } from "@/lib/i18n";

export type AssistantFormState = { error: MessageKey } | { saved: MessageKey } | null;

function text(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

export async function saveAssistantKey(_prev: AssistantFormState, formData: FormData): Promise<AssistantFormState> {
  await requireAdmin();
  const result = await saveApiKey(text(formData, "apiKey"));

  if (!result.ok && result.reason === "encryption") return { error: "assistant.needEncryption" };
  if (!result.ok) return { error: "assistant.invalidKey" };

  revalidatePath("/reglages");
  return { saved: "assistant.saved" };
}

export async function deleteAssistantKey(): Promise<void> {
  await requireAdmin();
  await clearApiKey();
  revalidatePath("/reglages");
}

export async function testAssistantKey(): Promise<AssistantFormState> {
  await requireAdmin();
  const resolved = await resolveApiKey();

  if (!resolved) return { error: "assistant.noKey" };

  const result = await openAiVoiceProvider.testKey(resolved.key);

  if (result === "auth") return { error: "assistant.testAuth" };
  if (result === "network") return { error: "assistant.testNetwork" };

  return { saved: "assistant.testOk" };
}

export async function saveAssistantPrefs(_prev: AssistantFormState, formData: FormData): Promise<AssistantFormState> {
  await requireAdmin();
  const ok = await savePreferences({
    model: text(formData, "model"),
    voice: text(formData, "voice"),
    responsesModel: text(formData, "responsesModel"),
    storeTranscripts: formData.get("storeTranscripts") === "on",
  });

  if (!ok) return { error: "assistant.invalidKey" };

  revalidatePath("/reglages");
  return { saved: "assistant.prefsSaved" };
}
