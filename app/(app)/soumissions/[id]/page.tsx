import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PrintButton } from "@/components/print-button";
import { SendQuoteForm } from "@/components/send-quote-form";
import { formatDateTime } from "@/lib/format";
import { jobTypeLabel } from "@/lib/labels";
import { t } from "@/lib/i18n";
import { prisma } from "@/lib/prisma";
import { deferToRequest } from "@/lib/request";
import { getSettings } from "@/lib/settings";

export const metadata: Metadata = {
  title: t("quote.title"),
};

export default async function QuotePage({ params }: { params: Promise<{ id: string }> }) {
  await deferToRequest();
  const { id } = await params;
  const submission = await prisma.submission.findUnique({
    where: { id },
    include: { job: { include: { client: true, address: true } } },
  });

  if (!submission) notFound();

  const settings = await getSettings();
  const { job } = submission;
  const pending = t("quote.pending");

  return (
    <main>
      <div className="no-print mb-6 flex flex-wrap items-center gap-3">
        <Link href={`/chantiers/${job.id}`} className="text-sm text-copper underline-offset-4 hover:underline">
          {t("jobs.detail")}
        </Link>
        <PrintButton />
        <SendQuoteForm submissionId={submission.id} />
      </div>
      <article className="mx-auto max-w-3xl bg-card px-6 py-8 text-ink print:bg-white">
        <header className="border-b border-line pb-4">
          <p className="text-xl font-semibold">{settings.name}</p>
          <p className="mt-1 text-sm">
            {t("quote.rbq")}
            {settings.rbqNumber ? ` ${settings.rbqNumber}` : ""}
          </p>
        </header>
        <h1 className="mt-6 text-3xl font-semibold">{t("quote.title")}</h1>
        <p className="mt-1 text-sm text-ink-soft">{formatDateTime(submission.createdAt)}</p>
        <section className="mt-8 grid gap-6 sm:grid-cols-2">
          <div>
            <h2 className="text-sm font-medium text-ink-soft">{t("jobs.chooseClient")}</h2>
            <p className="mt-1 font-medium">{job.client.name}</p>
            <p>{job.client.email}</p>
            <p>{job.client.phone}</p>
          </div>
          <div>
            <h2 className="text-sm font-medium text-ink-soft">{t("quote.worksite")}</h2>
            <p className="mt-1">
              {job.address.street}
              <br />
              {job.address.city} {job.address.postalCode}
            </p>
          </div>
        </section>
        <section className="mt-8">
          <h2 className="text-sm font-medium text-ink-soft">{t("jobs.type")}</h2>
          <p className="mt-1">{jobTypeLabel(job.type)}</p>
        </section>
        <section className="mt-6">
          <h2 className="text-sm font-medium text-ink-soft">{t("quote.scope")}</h2>
          <p className="mt-1 whitespace-pre-wrap leading-relaxed">{job.description}</p>
        </section>
        {/*
          Amounts stay placeholders until a numeric price exists.
          TPS is 5% of the pre-tax amount. TVQ is 9.975% of the pre-tax amount,
          not of the amount plus TPS. Do not invent a total before that price exists.
        */}
        <table className="mt-8 w-full text-sm">
          <tbody>
            <tr className="border-t border-line">
              <th className="py-2 text-left font-medium">{t("quote.pretax")}</th>
              <td className="py-2 text-right">{pending}</td>
            </tr>
            <tr className="border-t border-line">
              <th className="py-2 text-left font-medium">
                {t("quote.tps")}
                {settings.tpsNumber ? (
                  <span className="mt-1 block font-normal text-ink-soft">
                    {t("quote.tpsNumber")} {settings.tpsNumber}
                  </span>
                ) : null}
              </th>
              <td className="py-2 text-right align-top">{pending}</td>
            </tr>
            <tr className="border-t border-line">
              <th className="py-2 text-left font-medium">
                {t("quote.tvq")}
                {settings.tvqNumber ? (
                  <span className="mt-1 block font-normal text-ink-soft">
                    {t("quote.tvqNumber")} {settings.tvqNumber}
                  </span>
                ) : null}
              </th>
              <td className="py-2 text-right align-top">{pending}</td>
            </tr>
          </tbody>
        </table>
      </article>
    </main>
  );
}
