import type { Metadata } from "next";
import Link from "next/link";
import { statusLabel } from "@/lib/labels";
import { getI18n } from "@/lib/i18n/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { deferToRequest } from "@/lib/request";

const statuses = ["DRAFT", "SUBMITTED", "SENT", "WON", "LOST"] as const;

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("dashboard.title") };
}

export default async function DashboardPage() {
  await deferToRequest();
  const { t } = await getI18n();
  const user = await requireUser();
  const grouped = await prisma.job.groupBy({
    by: ["status"],
    _count: { _all: true },
  });
  const counts = new Map(grouped.map((row) => [row.status, row._count._all]));
  const recent = await prisma.job.findMany({
    orderBy: { updatedAt: "desc" },
    take: 5,
    include: { client: true, address: true },
  });

  return (
    <main>
      <h1 className="text-3xl font-semibold tracking-tight">{t("dashboard.title")}</h1>
      <p className="mt-2 text-ink-soft">{t("dashboard.hello", { name: user.name })}</p>
      <section className="mt-8">
        <h2 className="text-sm font-medium text-ink-soft">{t("dashboard.summary")}</h2>
        <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {statuses.map((status) => (
            <li key={status} className="rounded-md border border-line bg-card px-3 py-3">
              <p className="text-2xl font-semibold">{counts.get(status) ?? 0}</p>
              <p className="text-sm text-ink-soft">{statusLabel(status, t)}</p>
            </li>
          ))}
        </ul>
      </section>
      <section className="mt-10">
        <h2 className="text-lg font-semibold">{t("dashboard.recent")}</h2>
        {recent.length === 0 ? (
          <p className="mt-3 text-ink-soft">{t("dashboard.empty")}</p>
        ) : (
          <ul className="mt-3 divide-y divide-line rounded-md border border-line bg-card">
            {recent.map((job) => (
              <li key={job.id}>
                <Link href={`/chantiers/${job.id}`} className="block px-4 py-3 hover:bg-paper">
                  <span className="font-medium">{job.client.name}</span>
                  <span className="mt-1 block text-sm text-ink-soft">
                    {job.address.city} · {statusLabel(job.status, t)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
