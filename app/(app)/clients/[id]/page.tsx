import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MailThread } from "@/components/mail-thread";
import { StatusBadge } from "@/components/status-badge";
import { getI18n } from "@/lib/i18n/server";
import { syncMailboxIfStale } from "@/lib/mail/sync";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/access";
import { deferToRequest } from "@/lib/request";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("clients.title") };
}

export default async function ClientPage({ params }: { params: Promise<{ id: string }> }) {
  await deferToRequest();
  await requireAdmin();
  const { t } = await getI18n();
  const { id } = await params;
  await syncMailboxIfStale();
  const client = await prisma.client.findUnique({
    where: { id },
    include: {
      addresses: { orderBy: { createdAt: "asc" } },
      jobs: {
        orderBy: { updatedAt: "desc" },
        include: { address: true },
      },
    },
  });

  if (!client) notFound();

  const messages = await prisma.mailMessage.findMany({
    where: { clientId: client.id },
    orderBy: { sentAt: "asc" },
  });

  return (
    <main>
      <p className="text-sm">
        <Link href="/clients" className="text-copper underline-offset-4 hover:underline">
          {t("clients.back")}
        </Link>
      </p>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight">{client.name}</h1>
      <section className="mt-6">
        <h2 className="text-sm font-medium text-ink-soft">{t("clients.contact")}</h2>
        <p className="mt-1">{client.email}</p>
        <p>{client.phone}</p>
        <ul className="mt-2 space-y-1">
          {client.addresses.map((address) => (
            <li key={address.id}>
              {address.street}, {address.city} {address.postalCode}
            </li>
          ))}
        </ul>
      </section>
      <section className="mt-8">
        <h2 className="text-lg font-semibold">{t("clients.jobs")}</h2>
        {client.jobs.length === 0 ? (
          <p className="mt-3 text-ink-soft">{t("clients.none")}</p>
        ) : (
          <ul className="mt-3 divide-y divide-line rounded-md border border-line bg-card">
            {client.jobs.map((job) => (
              <li key={job.id}>
                <Link href={`/chantiers/${job.id}`} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-paper">
                  <span>
                    <span className="font-medium">
                      {job.address.street}, {job.address.city}
                    </span>
                  </span>
                  <StatusBadge status={job.status} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
      <MailThread messages={messages} clientId={client.id} jobId={client.jobs[0]?.id ?? ""} />
    </main>
  );
}
