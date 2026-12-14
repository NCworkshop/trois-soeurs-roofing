import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MailThread } from "@/components/mail-thread";
import { StatusBadge } from "@/components/status-badge";
import { withBasePath } from "@/lib/base-path";
import { formatDateTime } from "@/lib/format";
import { getI18n } from "@/lib/i18n/server";
import { jobTypeLabel, priorityLabel } from "@/lib/labels";
import { syncMailboxIfStale } from "@/lib/mail/sync";
import { prisma } from "@/lib/prisma";
import { deferToRequest } from "@/lib/request";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("jobs.detail") };
}

function photoSrc(photo: { id: string; url: string }): string {
  if (photo.url.startsWith("local/")) {
    return withBasePath(`/api/photos/${photo.id}`);
  }

  return photo.url;
}

export default async function JobDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ envoye?: string; courriel?: string }>;
}) {
  await deferToRequest();
  const { t, locale } = await getI18n();
  const { id } = await params;
  const query = await searchParams;
  await syncMailboxIfStale();
  const job = await prisma.job.findUnique({
    where: { id },
    include: {
      client: true,
      address: true,
      photos: { orderBy: { createdAt: "asc" } },
    },
  });

  if (!job) notFound();

  const messages = await prisma.mailMessage.findMany({
    where: { clientId: job.clientId },
    orderBy: { sentAt: "asc" },
  });

  return (
    <main>
      <p className="text-sm text-ink-soft">
        <Link href="/chantiers" className="text-copper underline-offset-4 hover:underline">
          {t("nav.jobs")}
        </Link>
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <h1 className="text-3xl font-semibold tracking-tight">{job.client.name}</h1>
        <StatusBadge status={job.status} />
      </div>
      {query.envoye === "1" ? (
        <p role="status" className="mt-4 rounded-md border border-line bg-card px-3 py-2 text-sm">
          {query.courriel === "manuel" ? t("mail.sentStub") : t("quote.sent")}
        </p>
      ) : null}
      <p className="mt-6">
        <Link href={`/chantiers/${job.id}/soumission`} className="inline-block rounded-md bg-copper px-4 py-2 text-sm font-semibold text-white">
          {t("quote.generate")}
        </Link>
      </p>
      <dl className="mt-8 grid gap-4 sm:grid-cols-2">
        <Item label={t("jobs.columnAddress")} value={`${job.address.street}, ${job.address.city} ${job.address.postalCode}`} />
        <Item label={t("jobs.type")} value={jobTypeLabel(job.type, t)} />
        <Item label={t("jobs.priority")} value={priorityLabel(job.priority, t)} />
        <Item label={t("jobs.phone")} value={job.client.phone} />
        <Item label={t("jobs.email")} value={job.client.email} />
      </dl>
      <section className="mt-8">
        <h2 className="text-lg font-semibold">{t("jobs.description")}</h2>
        <p className="mt-2 max-w-2xl whitespace-pre-wrap leading-relaxed">{job.description}</p>
      </section>
      <section className="mt-8">
        <h2 className="text-lg font-semibold">{t("jobs.photos")}</h2>
        {job.photos.length === 0 ? (
          <p className="mt-3 text-ink-soft">{t("jobs.noPhotos")}</p>
        ) : (
          <ul className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {job.photos.map((photo) => (
              <li key={photo.id} className="overflow-hidden rounded-md border border-line bg-card">
                {/* The session cookie must travel with the request, which next/image does not do. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={photoSrc(photo)} alt={t("photos.alt")} className="aspect-[4/3] w-full object-cover" />
                <p className="px-3 py-2 text-sm text-ink-soft">
                  {t("jobs.uploaded")} {formatDateTime(photo.createdAt, locale)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
      <MailThread messages={messages} clientId={job.clientId} jobId={job.id} />
    </main>
  );
}

function Item({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-sm text-ink-soft">{label}</dt>
      <dd className="mt-1">{value}</dd>
    </div>
  );
}
