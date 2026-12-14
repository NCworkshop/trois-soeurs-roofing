import type { Metadata } from "next";
import Link from "next/link";
import { StatusBadge } from "@/components/status-badge";
import { formatDateTime, formatMoney } from "@/lib/format";
import { getI18n } from "@/lib/i18n/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/access";
import { deferToRequest } from "@/lib/request";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("nav.quotes") };
}

export default async function QuotesPage() {
  await deferToRequest();
  await requireAdmin();
  const { t, locale } = await getI18n();
  const submissions = await prisma.submission.findMany({
    orderBy: { createdAt: "desc" },
    include: { job: { include: { client: true } } },
  });

  return (
    <main>
      <h1 className="text-3xl font-semibold tracking-tight">{t("nav.quotes")}</h1>
      {submissions.length === 0 ? (
        <p className="mt-6 text-ink-soft">{t("quote.listEmpty")}</p>
      ) : (
        <ul className="mt-6 divide-y divide-line rounded-md border border-line bg-card">
          {submissions.map((submission) => (
            <li key={submission.id}>
              <Link href={`/soumissions/${submission.id}`} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-paper">
                <span>
                  <span className="font-medium">{submission.job.client.name}</span>
                  <span className="mt-1 block text-sm text-ink-soft">
                    {formatDateTime(submission.createdAt, locale)}
                    {submission.pretaxCents == null ? "" : ` · ${formatMoney(submission.pretaxCents, locale)}`}
                  </span>
                </span>
                <StatusBadge status={submission.job.status} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
