import type { Metadata } from "next";
import { setLocale } from "@/app/(app)/reglages/actions";
import { PricingForm } from "@/components/pricing-form";
import { SettingsForm } from "@/components/settings-form";
import { getI18n } from "@/lib/i18n/server";
import { deferToRequest } from "@/lib/request";
import { getSettings } from "@/lib/settings";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("settings.title") };
}

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ langue?: string }> }) {
  await deferToRequest();
  const { t, locale } = await getI18n();
  const settings = await getSettings();
  const query = await searchParams;

  return (
    <main>
      <h1 className="text-3xl font-semibold tracking-tight">{t("settings.title")}</h1>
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
      <section className="mt-12">
        <p className="text-ink-soft">{t("settings.intro")}</p>
        <SettingsForm
          name={settings.name}
          rbqNumber={settings.rbqNumber}
          tpsNumber={settings.tpsNumber}
          tvqNumber={settings.tvqNumber}
        />
      </section>
      <PricingForm pricing={settings.pricing} />
    </main>
  );
}
