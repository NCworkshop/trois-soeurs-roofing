import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { StartAutomaticForm } from "@/components/start-automatic-form";
import { getI18n } from "@/lib/i18n/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/access";
import { deferToRequest } from "@/lib/request";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("quote.chooserTitle") };
}

export default async function QuoteChooserPage({ params }: { params: Promise<{ id: string }> }) {
  await deferToRequest();
  await requireAdmin();
  const { t } = await getI18n();
  const { id } = await params;
  const job = await prisma.job.findUnique({
    where: { id },
    include: { client: true, address: true },
  });

  if (!job) notFound();

  const draft = await prisma.submission.findFirst({
    where: { jobId: job.id, sentAt: null, mode: "automatic" },
    orderBy: { createdAt: "desc" },
  });

  return (
    <main>
      <p className="text-sm">
        <Link href={`/chantiers/${job.id}`} className="text-copper underline-offset-4 hover:underline">
          {t("jobs.detail")}
        </Link>
      </p>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight">{t("quote.chooserTitle")}</h1>
      <p className="mt-2 text-ink-soft">{t("quote.chooserIntro")}</p>
      <p className="mt-2 text-sm">
        {job.client.name}
        <span className="text-ink-soft">
          {" "}
          · {job.address.street}, {job.address.city}
        </span>
      </p>
      <div className="mt-8 grid gap-4 md:grid-cols-2">
        <article className="flex flex-col rounded-md border border-line bg-card p-5">
          <h2 className="text-xl font-semibold">{t("quote.automaticTitle")}</h2>
          <p className="mt-2 flex-1 leading-relaxed text-ink-soft">{t("quote.automaticBody")}</p>
          <div className="mt-6">
            <StartAutomaticForm jobId={job.id} resumeId={draft?.id ?? null} />
          </div>
        </article>
        <article className="flex flex-col rounded-md border border-line bg-card p-5">
          <h2 className="text-xl font-semibold">{t("quote.compagnonTitle")}</h2>
          <p className="mt-2 flex-1 leading-relaxed text-ink-soft">{t("quote.compagnonBody")}</p>
          <div className="mt-6">
            <Link
              href={`/roofer-compagnon?chantier=${job.id}`}
              className="inline-block rounded-md border border-line bg-white px-4 py-2 text-sm font-semibold"
            >
              {t("quote.compagnonOpen")}
            </Link>
          </div>
        </article>
      </div>
    </main>
  );
}
