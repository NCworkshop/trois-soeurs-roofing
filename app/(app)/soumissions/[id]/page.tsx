import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AutomaticQuoteWizard } from "@/components/automatic-quote-wizard";
import { PrintButton } from "@/components/print-button";
import { QuoteLinesForm } from "@/components/quote-lines-form";
import { SendQuoteForm } from "@/components/send-quote-form";
import { retryMeasurement } from "@/app/(app)/soumissions/estimate-actions";
import { withBasePath } from "@/lib/base-path";
import { readAnswers, readLines, readMeasurement, readSummary } from "@/lib/estimate/storage";
import { formatDateTime, formatNumber } from "@/lib/format";
import { getI18n } from "@/lib/i18n/server";
import { jobTypeLabel } from "@/lib/labels";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/access";
import { deferToRequest } from "@/lib/request";
import { getSettings } from "@/lib/settings";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("quote.title") };
}

function satelliteSrc(latitude: number | null, longitude: number | null): string | null {
  if (!process.env.GOOGLE_MAPS_API_KEY?.trim() || latitude == null || longitude == null) return null;

  return withBasePath(`/api/satellite?lat=${encodeURIComponent(String(latitude))}&lng=${encodeURIComponent(String(longitude))}`);
}

export default async function QuotePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ modifier?: string }>;
}) {
  await deferToRequest();
  await requireAdmin();
  const { t, locale } = await getI18n();
  const { id } = await params;
  const query = await searchParams;
  const submission = await prisma.submission.findUnique({
    where: { id },
    include: { job: { include: { client: true, address: true } } },
  });

  if (!submission) notFound();

  const settings = await getSettings();
  const { job } = submission;
  const measurement = readMeasurement(submission.measurementJson);
  const answers = readAnswers(submission.answersJson);
  const lines = readLines(submission.linesJson);
  const summary = readSummary(submission.summaryJson);
  const showWizard = submission.mode === "automatic" && !submission.sentAt && (lines.length === 0 || query.modifier === "1");
  const address = `${job.address.street}, ${job.address.city} ${job.address.postalCode}`;

  if (showWizard) {
    return (
      <main>
        <div className="no-print mb-6 flex flex-wrap items-center gap-3">
          <Link href={`/chantiers/${job.id}`} className="text-sm text-copper underline-offset-4 hover:underline">
            {t("jobs.detail")}
          </Link>
          <form action={retryMeasurement}>
            <input type="hidden" name="submissionId" value={submission.id} />
            <button type="submit" className="rounded-md border border-line bg-card px-4 py-2 text-sm font-semibold">
              {t("measure.retry")}
            </button>
          </form>
        </div>
        <h1 className="text-3xl font-semibold tracking-tight">{t("quote.automaticTitle")}</h1>
        <AutomaticQuoteWizard
          submissionId={submission.id}
          address={address}
          measurement={measurement}
          answers={answers}
          jobType={job.type}
          hasCalculated={lines.length > 0}
          satelliteSrc={satelliteSrc(measurement.latitude, measurement.longitude)}
          initialStep={1}
        />
      </main>
    );
  }

  const pending = t("quote.pending");

  return (
    <main>
      <div className="no-print mb-6 flex flex-wrap items-center gap-3">
        <Link href={`/chantiers/${job.id}`} className="text-sm text-copper underline-offset-4 hover:underline">
          {t("jobs.detail")}
        </Link>
        {submission.mode === "automatic" && !submission.sentAt ? (
          <Link href={`/soumissions/${submission.id}?modifier=1`} className="text-sm font-semibold text-copper underline-offset-4 hover:underline">
            {t("quote.editInputs")}
          </Link>
        ) : null}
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
        <p className="mt-1 text-sm text-ink-soft">{formatDateTime(submission.createdAt, locale)}</p>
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
          <p className="mt-1">{jobTypeLabel(job.type, t)}</p>
        </section>
        <section className="mt-6">
          <h2 className="text-sm font-medium text-ink-soft">{t("quote.scope")}</h2>
          <p className="mt-1 whitespace-pre-wrap leading-relaxed">{job.description}</p>
        </section>
        {summary ? (
          <dl className="mt-8 grid gap-4 sm:grid-cols-2">
            <Item label={t("quote.planLabel")} value={`${formatNumber(summary.planAreaSqFt, locale, 0)} ${t("measure.unitSqFt")}`} />
            <Item label={t("quote.surfaceLabel")} value={`${formatNumber(summary.surfaceAreaSqFt, locale, 0)} ${t("measure.unitSqFt")}`} />
            <Item label={t("quote.pitchFactorLabel")} value={formatNumber(summary.pitchFactor, locale, 2)} />
            <Item label={t("quote.squaresLabel")} value={formatNumber(summary.squaresWithWaste, locale, 1)} />
            <Item label={t("quote.wasteLabel")} value={`${formatNumber(summary.wastePercent, locale, 0)} %`} />
            <Item label={t("quote.complexityLabel")} value={t(`complexity.${summary.complexity}`)} />
          </dl>
        ) : null}
        {lines.length > 0 ? (
          <div className="mt-8">
            {submission.sentAt ? <p className="mb-3 text-sm text-ink-soft">{t("quote.sentLocked")}</p> : null}
            <QuoteLinesForm
              submissionId={submission.id}
              lines={lines}
              marginPercent={submission.marginPercent}
              summary={summary}
              readOnly={submission.sentAt != null}
              tpsNumber={settings.tpsNumber}
              tvqNumber={settings.tvqNumber}
            />
            <p className="mt-4 text-sm text-ink-soft">{t("quote.priceNote")}</p>
          </div>
        ) : (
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
        )}
      </article>
    </main>
  );
}

function Item({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-sm text-ink-soft">{label}</dt>
      <dd className="mt-1 font-medium">{value}</dd>
    </div>
  );
}
