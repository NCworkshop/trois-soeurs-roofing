import type { Metadata } from "next";
import Link from "next/link";
import { rooferCompagnonUrl } from "@/lib/compagnon";
import { getI18n } from "@/lib/i18n/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/access";
import { deferToRequest } from "@/lib/request";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("compagnon.title") };
}

export default async function RooferCompagnonPage({
  searchParams,
}: {
  searchParams: Promise<{ chantier?: string }>;
}) {
  await deferToRequest();
  await requireAdmin();
  const { t } = await getI18n();
  const query = await searchParams;
  const job = query.chantier ? await prisma.job.findUnique({ where: { id: query.chantier } }) : null;
  const url = rooferCompagnonUrl();

  return (
    <main className="max-w-2xl">
      <p className="text-sm">
        <Link href={job ? `/chantiers/${job.id}` : "/chantiers"} className="text-copper underline-offset-4 hover:underline">
          {job ? t("compagnon.backJob") : t("compagnon.backList")}
        </Link>
      </p>
      <p className="mt-6 text-sm font-semibold uppercase tracking-wide text-copper">{t("compagnon.soon")}</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">{t("compagnon.title")}</h1>
      <p className="mt-4 leading-relaxed text-ink-soft">{t("compagnon.body")}</p>
      {url ? (
        <p className="mt-6">
          <a href={url} rel="noreferrer" target="_blank" className="font-semibold text-copper underline-offset-4 hover:underline">
            {t("compagnon.open")}
          </a>
        </p>
      ) : null}
    </main>
  );
}
