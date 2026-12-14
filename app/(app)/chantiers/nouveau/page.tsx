import type { Metadata } from "next";
import { JobForm } from "@/components/job-form";
import { getI18n } from "@/lib/i18n/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/access";
import { deferToRequest } from "@/lib/request";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("jobs.new") };
}

export default async function NewJobPage() {
  await deferToRequest();
  await requireAdmin();
  const { t } = await getI18n();
  const clients = await prisma.client.findMany({
    orderBy: { name: "asc" },
    include: { addresses: { orderBy: { city: "asc" } } },
  });

  return (
    <main>
      <h1 className="text-3xl font-semibold tracking-tight">{t("jobs.new")}</h1>
      <JobForm
        clients={clients.map((client) => ({
          id: client.id,
          name: client.name,
          addresses: client.addresses.map((address) => ({
            id: address.id,
            label: `${address.street}, ${address.city} ${address.postalCode}`,
          })),
        }))}
      />
    </main>
  );
}
