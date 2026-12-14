import type { Metadata } from "next";
import { t } from "@/lib/i18n";

export const metadata: Metadata = {
  title: t("nav.clients"),
};

export default function ClientsPage() {
  return (
    <main>
      <h1 className="text-3xl font-semibold tracking-tight">{t("nav.clients")}</h1>
    </main>
  );
}
