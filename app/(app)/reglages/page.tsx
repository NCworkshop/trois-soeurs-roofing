import type { Metadata } from "next";
import { replayIntroTutorial, setIntroTutorialSeen, setLocale } from "@/app/(app)/reglages/actions";
import { AssistantSettings } from "@/components/assistant-settings";
import { MailSettings } from "@/components/mail-settings";
import { PricingForm } from "@/components/pricing-form";
import { SettingsForm } from "@/components/settings-form";
import { getI18n } from "@/lib/i18n/server";
import { encryptionReady, googleReady, microsoftReady } from "@/lib/mail/env";
import { syncMailboxIfStale } from "@/lib/mail/sync";
import { assistantPreferences } from "@/lib/assistant/secrets";
import { mailAccountView } from "@/lib/mail/store";
import { requireAdmin } from "@/lib/access";
import { deferToRequest } from "@/lib/request";
import { getSettings } from "@/lib/settings";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("settings.title") };
}

const notices = ["ok", "annule", "erreur", "cle", "google", "microsoft"] as const;

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ langue?: string; courriel?: string }>;
}) {
  await deferToRequest();
  const user = await requireAdmin();
  const { t, locale } = await getI18n();
  await syncMailboxIfStale();
  const settings = await getSettings();
  const account = await mailAccountView();
  const assistant = await assistantPreferences();
  const query = await searchParams;
  const notice = notices.find((item) => item === query.courriel) ?? null;

  return (
    <main>
      <h1 className="text-3xl font-semibold tracking-tight">{t("settings.title")}</h1>
      <section className="mt-6 max-w-xl rounded-md border border-line bg-card p-4">
        <form action={setIntroTutorialSeen} className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-sm font-medium">
            <input type="checkbox" name="seen" defaultChecked={user.introTutorialSeen} />
            {t("tutorial.seen")}
          </label>
          <button type="submit" className="rounded-md border border-line bg-white px-3 py-2 text-sm font-semibold">
            {t("tutorial.save")}
          </button>
        </form>
        <p className="mt-2 text-sm text-ink-soft">{t("tutorial.seenHint")}</p>
        <form action={replayIntroTutorial} className="mt-3">
          <button type="submit" className="text-sm font-semibold text-copper underline-offset-4 hover:underline">
            {t("tutorial.replay")}
          </button>
        </form>
      </section>
      <section className="mt-8 max-w-xl">
        <h2 className="text-xl font-semibold">{t("settings.language")}</h2>
        <p className="mt-2 text-ink-soft">{t("settings.languageIntro")}</p>
        {query.langue === "1" ? (
          <p role="status" className="mt-4 rounded-md border border-line bg-card px-3 py-2 text-sm">
            {t("settings.languageSaved")}
          </p>
        ) : null}
        <form action={setLocale} className="mt-4 flex flex-wrap items-center gap-4 text-sm">
          <label className="inline-flex items-center gap-2">
            <input type="radio" name="locale" value="fr" defaultChecked={locale === "fr"} />
            {t("settings.french")}
          </label>
          <label className="inline-flex items-center gap-2">
            <input type="radio" name="locale" value="en" defaultChecked={locale === "en"} />
            {t("settings.english")}
          </label>
          <button type="submit" className="rounded-md bg-copper px-4 py-2 font-semibold text-white">
            {t("settings.saveLanguage")}
          </button>
        </form>
      </section>
      <div id="assistant" className="scroll-mt-24">
      <AssistantSettings
        hint={assistant.hint}
        source={assistant.source}
        canStoreKey={assistant.canStoreKey}
        model={assistant.model}
        voice={assistant.voice}
        responsesModel={assistant.responsesModel}
        storeTranscripts={assistant.storeTranscripts}
      />
      </div>
      <div id="courriel" className="scroll-mt-24">
      <MailSettings
        account={account}
        encryptionReady={encryptionReady()}
        googleReady={googleReady()}
        microsoftReady={microsoftReady()}
        notice={notice}
      />
      </div>
      <section id="entreprise" className="mt-12 scroll-mt-24">
        <p className="text-ink-soft">{t("settings.intro")}</p>
        <SettingsForm
          name={settings.name}
          rbqNumber={settings.rbqNumber}
          tpsNumber={settings.tpsNumber}
          tvqNumber={settings.tvqNumber}
        />
      </section>
      <div id="prix" className="scroll-mt-24">
        <PricingForm pricing={settings.pricing} />
      </div>
    </main>
  );
}
