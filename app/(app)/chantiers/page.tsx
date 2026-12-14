import type { Metadata } from "next";
import { t } from "@/lib/i18n";

export const metadata: Metadata = {
  title: t("nav.jobs"),
};

export default function JobsPage() {
  return (
    <main>
      <h1 className="text-3xl font-semibold tracking-tight">{t("nav.jobs")}</h1>
    </main>
  );
}
