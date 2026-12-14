import type { Metadata } from "next";
import { SettingsForm } from "@/components/settings-form";
import { t } from "@/lib/i18n";
import { deferToRequest } from "@/lib/request";
import { getSettings } from "@/lib/settings";

export const metadata: Metadata = {
  title: t("settings.title"),
};

export default async function SettingsPage() {
  await deferToRequest();
  const settings = await getSettings();

  return (
    <main>
      <h1 className="text-3xl font-semibold tracking-tight">{t("settings.title")}</h1>
      <p className="mt-2 text-ink-soft">{t("settings.intro")}</p>
      <SettingsForm
        name={settings.name}
        rbqNumber={settings.rbqNumber}
        tpsNumber={settings.tpsNumber}
        tvqNumber={settings.tvqNumber}
      />
    </main>
  );
}
