"use client";

import { useActionState } from "react";
import { deleteAssistantKey, saveAssistantKey, saveAssistantPrefs, testAssistantKey } from "@/app/(app)/reglages/assistant-actions";
import { LIVE_MODELS, VOICES } from "@/lib/assistant/catalog";
import { useT } from "@/lib/i18n/client";

const fieldClass =
  "mt-1 w-full rounded-md border border-line bg-white px-3 py-2 text-ink outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-copper";

const voiceLabel = {
  brise: "assistant.voiceBrise",
  sillage: "assistant.voiceSillage",
  marin: "assistant.voiceMarin",
  gleam: "assistant.voiceGleam",
  willow: "assistant.voiceWillow",
} as const;

export function AssistantSettings({
  hint,
  source,
  canStoreKey,
  model,
  voice,
  responsesModel,
  storeTranscripts,
}: {
  hint: string;
  source: "account" | "env" | "none";
  canStoreKey: boolean;
  model: string;
  voice: string;
  responsesModel: string;
  storeTranscripts: boolean;
}) {
  const t = useT();
  const [keyState, saveKey, keyPending] = useActionState(saveAssistantKey, null);
  const [testState, testKey, testPending] = useActionState(testAssistantKey, null);
  const [prefState, savePrefs, prefPending] = useActionState(saveAssistantPrefs, null);

  return (
    <section className="mt-12 max-w-3xl">
      <h2 className="text-xl font-semibold">{t("assistant.title")}</h2>
      <p className="mt-2 text-ink-soft">{t("assistant.intro")}</p>
      <p className="mt-2 rounded-md border border-line bg-card px-3 py-2 text-sm">{t("assistant.privacy")}</p>
      {source === "account" ? <p className="mt-4 text-sm font-medium">{t("assistant.usingAccount", { hint })}</p> : null}
      {source === "env" ? <p className="mt-4 text-sm font-medium">{t("assistant.usingEnv", { hint })}</p> : null}
      {source === "none" ? <p className="mt-4 text-sm text-copper">{t("assistant.noKey")}</p> : null}
      {!canStoreKey ? <p className="mt-2 text-sm text-copper">{t("assistant.needEncryption")}</p> : null}
      <form action={saveKey} className="mt-4 flex flex-wrap items-end gap-3">
        <label className="block min-w-64 flex-1 text-sm font-medium">
          {source === "account" ? t("assistant.replace") : t("assistant.key")}
          <input name="apiKey" type="password" autoComplete="off" placeholder={t("assistant.keyHint")} className={fieldClass} />
        </label>
        <button type="submit" disabled={keyPending || !canStoreKey} className="rounded-md bg-copper px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
          {source === "account" ? t("assistant.replace") : t("assistant.saveKey")}
        </button>
      </form>
      {keyState && "error" in keyState ? <p className="mt-2 text-sm text-copper">{t(keyState.error)}</p> : null}
      {keyState && "saved" in keyState ? <p className="mt-2 text-sm">{t(keyState.saved)}</p> : null}
      <div className="mt-3 flex flex-wrap gap-2">
        <form action={testKey}>
          <button type="submit" disabled={testPending || source === "none"} className="rounded-md border border-line bg-white px-4 py-2 text-sm font-semibold disabled:opacity-60">
            {testPending ? t("assistant.testing") : t("assistant.test")}
          </button>
        </form>
        {source === "account" ? (
          <form action={deleteAssistantKey}>
            <button type="submit" className="rounded-md border border-line bg-white px-4 py-2 text-sm font-semibold text-copper">
              {t("assistant.remove")}
            </button>
          </form>
        ) : null}
      </div>
      {testState && "error" in testState ? <p className="mt-2 text-sm text-copper">{t(testState.error)}</p> : null}
      {testState && "saved" in testState ? <p className="mt-2 text-sm">{t(testState.saved)}</p> : null}
      <form action={savePrefs} className="mt-6 grid gap-4 sm:grid-cols-2">
        {prefState && "saved" in prefState ? <p className="text-sm sm:col-span-2">{t(prefState.saved)}</p> : null}
        <label className="block text-sm font-medium">
          {t("assistant.model")}
          <select name="model" defaultValue={model} className={fieldClass}>
            {LIVE_MODELS.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-medium">
          {t("assistant.voice")}
          <select name="voice" defaultValue={voice} className={fieldClass}>
            {VOICES.map((item) => (
              <option key={item} value={item}>
                {t(voiceLabel[item])}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-medium sm:col-span-2">
          {t("assistant.responsesModel")}
          <input name="responsesModel" defaultValue={responsesModel} className={fieldClass} />
        </label>
        <label className="flex items-center gap-2 text-sm sm:col-span-2">
          <input type="checkbox" name="storeTranscripts" defaultChecked={storeTranscripts} />
          {t("assistant.transcripts")}
        </label>
        <button type="submit" disabled={prefPending} className="w-fit rounded-md bg-copper px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
          {t("assistant.savePrefs")}
        </button>
      </form>
    </section>
  );
}
