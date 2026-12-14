import type { Metadata } from "next";
import Link from "next/link";
import { getI18n } from "@/lib/i18n/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/access";
import { deferToRequest } from "@/lib/request";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("clients.title") };
}

export default async function ClientsPage() {
  await deferToRequest();
  await requireAdmin();
  const { t } = await getI18n();
  const clients = await prisma.client.findMany({
    orderBy: { name: "asc" },
    include: {
      addresses: { orderBy: { createdAt: "asc" }, take: 1 },
      _count: { select: { jobs: true } },
    },
  });

  return (
    <main>
      <h1 className="text-3xl font-semibold tracking-tight">{t("clients.title")}</h1>
      {clients.length === 0 ? (
        <p className="mt-6 text-ink-soft">{t("clients.empty")}</p>
      ) : (
        <>
          <ul className="mt-6 space-y-3 md:hidden">
            {clients.map((client) => (
              <li key={client.id} className="rounded-md border border-line bg-card p-4">
                <Link href={`/clients/${client.id}`} className="font-semibold text-copper underline-offset-4 hover:underline">
                  {client.name}
                </Link>
                <p className="mt-1 text-sm text-ink-soft">{client.email}</p>
                <p className="text-sm text-ink-soft">{client.phone}</p>
                <p className="mt-2 text-sm">
                  {client._count.jobs} {t("clients.jobs")}
                </p>
              </li>
            ))}
          </ul>
          <div className="mt-6 hidden overflow-x-auto rounded-md border border-line bg-card md:block">
            <table className="w-full min-w-[36rem] text-left text-sm">
              <thead className="border-b border-line text-ink-soft">
                <tr>
                  <th className="px-4 py-3 font-medium">{t("jobs.name")}</th>
                  <th className="px-4 py-3 font-medium">{t("jobs.email")}</th>
                  <th className="px-4 py-3 font-medium">{t("jobs.phone")}</th>
                  <th className="px-4 py-3 font-medium">{t("jobs.city")}</th>
                  <th className="px-4 py-3 font-medium">{t("clients.jobs")}</th>
                </tr>
              </thead>
              <tbody>
                {clients.map((client) => (
                  <tr key={client.id} className="border-b border-line last:border-0">
                    <td className="px-4 py-3">
                      <Link href={`/clients/${client.id}`} className="font-medium text-copper underline-offset-4 hover:underline">
                        {client.name}
                      </Link>
                    </td>
                    <td className="px-4 py-3">{client.email}</td>
                    <td className="px-4 py-3">{client.phone}</td>
                    <td className="px-4 py-3">{client.addresses[0]?.city ?? ""}</td>
                    <td className="px-4 py-3">{client._count.jobs}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </main>
  );
}
