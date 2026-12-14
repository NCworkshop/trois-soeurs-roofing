import type { Metadata } from "next";
import { t } from "@/lib/i18n";

export const metadata: Metadata = {
  title: t("nav.quotes"),
};

export default function QuotesPage() {
  return (
    <main>
      <h1 className="text-3xl font-semibold tracking-tight">{t("nav.quotes")}</h1>
    </main>
  );
}
