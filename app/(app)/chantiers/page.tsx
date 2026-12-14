import type { Metadata } from "next";
import Link from "next/link";
import { t } from "@/lib/i18n";

export const metadata: Metadata = {
  title: t("nav.jobs"),
};

export default function JobsPage() {
  return (
    <main>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-semibold tracking-tight">{t("nav.jobs")}</h1>
        <Link href="/chantiers/nouveau" className="rounded-md bg-copper px-4 py-2 text-sm font-semibold text-white">
          {t("jobs.new")}
        </Link>
      </div>
    </main>
  );
}
