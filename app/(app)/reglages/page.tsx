import type { Metadata } from "next";
import { t } from "@/lib/i18n";

export const metadata: Metadata = {
  title: t("nav.settings"),
};

export default function SettingsPage() {
  return (
    <main>
      <h1 className="text-3xl font-semibold tracking-tight">{t("nav.settings")}</h1>
    </main>
  );
}
