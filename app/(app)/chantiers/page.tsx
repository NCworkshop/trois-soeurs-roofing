import type { Metadata } from "next";
import Link from "next/link";
import { StatusBadge } from "@/components/status-badge";
import { jobFilterFor } from "@/lib/access";
import { requireUser } from "@/lib/auth";
import { canUseOffice } from "@/lib/crew/roles";
import { jobTypeLabel, priorityLabel, priorityRank } from "@/lib/labels";
import { getI18n } from "@/lib/i18n/server";
import { prisma } from "@/lib/prisma";
import { deferToRequest } from "@/lib/request";

const statuses = ["DRAFT", "SUBMITTED", "SENT", "WON", "LOST"] as const;

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("nav.jobs") };
}

function hrefFor(statut: string | undefined, tri: string): string {
  const params = new URLSearchParams();

  if (statut) params.set("statut", statut);
  if (tri === "recent") params.set("tri", "recent");

  const query = params.toString();
  return query ? `/chantiers?${query}` : "/chantiers";
}

export default async function JobsPage({
  searchParams,
}: {
  searchParams: Promise<{ statut?: string; tri?: string }>;
}) {
  await deferToRequest();
  const { t } = await getI18n();
  const user = await requireUser();
  const query = await searchParams;
  const statut = statuses.find((status) => status === query.statut);
  const tri = query.tri === "recent" ? "recent" : "priorite";
  const jobs = await prisma.job.findMany({
    where: { ...(statut ? { status: statut } : {}), ...jobFilterFor(user) },
    include: { client: true, address: true },
    orderBy: { updatedAt: "desc" },
  });
  const ordered =
    tri === "recent"
      ? jobs
      : [...jobs].sort((left, right) => priorityRank[left.priority] - priorityRank[right.priority]);

  return (
    <main>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-semibold tracking-tight">{t("nav.jobs")}</h1>
        {canUseOffice(user.role) ? (
          <Link href="/chantiers/nouveau" data-assistant="new-job" className="rounded-md bg-copper px-4 py-2 text-sm font-semibold text-white">
            {t("jobs.new")}
          </Link>
        ) : null}
      </div>

      <div className="mt-6 flex flex-col gap-3 text-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-2 overflow-x-auto">
          <FilterLink href={hrefFor(undefined, tri)} active={!statut}>
            {t("jobs.all")}
          </FilterLink>
          {statuses.map((status) => (
            <FilterLink key={status} href={hrefFor(status, tri)} active={statut === status}>
              {t(`status.${status}`)}
            </FilterLink>
          ))}
        </div>
        <div className="flex gap-2">
          <span className="self-center text-ink-soft">{t("jobs.sort")}</span>
          <FilterLink href={hrefFor(statut, "priorite")} active={tri === "priorite"}>
            {t("jobs.byPriority")}
          </FilterLink>
          <FilterLink href={hrefFor(statut, "recent")} active={tri === "recent"}>
            {t("jobs.byRecent")}
          </FilterLink>
        </div>
      </div>

      {ordered.length === 0 ? (
        <p className="mt-8 text-ink-soft">{canUseOffice(user.role) || user.role === "FOREMAN" ? t("jobs.empty") : t("crew.noneAssigned")}</p>
      ) : (
        <>
          <ul className="mt-6 space-y-3 md:hidden">
            {ordered.map((job) => (
              <li key={job.id} className="rounded-md border border-line bg-card p-4">
                <Link href={`/chantiers/${job.id}`} className="block">
                  <span className="font-semibold">{job.client.name}</span>
                  <span className="mt-1 block text-sm text-ink-soft">
                    {job.address.street}, {job.address.city}
                  </span>
                  <span className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                    <StatusBadge status={job.status} />
                    <span>{jobTypeLabel(job.type, t)}</span>
                    <span className="text-ink-soft">{priorityLabel(job.priority, t)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <div className="mt-6 hidden overflow-x-auto rounded-md border border-line bg-card md:block">
            <table className="w-full min-w-[40rem] text-left text-sm">
              <thead className="border-b border-line text-ink-soft">
                <tr>
                  <th className="px-4 py-3 font-medium">{t("jobs.columnClient")}</th>
                  <th className="px-4 py-3 font-medium">{t("jobs.columnAddress")}</th>
                  <th className="px-4 py-3 font-medium">{t("jobs.columnType")}</th>
                  <th className="px-4 py-3 font-medium">{t("jobs.columnPriority")}</th>
                  <th className="px-4 py-3 font-medium">{t("jobs.columnStatus")}</th>
                </tr>
              </thead>
              <tbody>
                {ordered.map((job) => (
                  <tr key={job.id} className="border-b border-line last:border-0">
                    <td className="px-4 py-3">
                      <Link href={`/chantiers/${job.id}`} className="font-medium text-copper underline-offset-4 hover:underline">
                        {job.client.name}
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      {job.address.street}, {job.address.city}
                    </td>
                    <td className="px-4 py-3">{jobTypeLabel(job.type, t)}</td>
                    <td className="px-4 py-3">{priorityLabel(job.priority, t)}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={job.status} />
                    </td>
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

function FilterLink({ href, active, children }: { href: string; active: boolean; children: string }) {
  return (
    <Link
      href={href}
      className={`shrink-0 rounded-full px-3 py-1 ${active ? "bg-copper text-white" : "bg-card text-ink ring-1 ring-line"}`}
      aria-current={active ? "page" : undefined}
    >
      {children}
    </Link>
  );
}
