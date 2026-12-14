import type { Metadata } from "next";
import Link from "next/link";
import { replayIntroTutorial } from "@/app/(app)/reglages/actions";
import { jobFilterFor } from "@/lib/access";
import { requireUser } from "@/lib/auth";
import { withBasePath } from "@/lib/base-path";
import { canSeeMoney, seesAllJobs } from "@/lib/crew/roles";
import { estimatedLabourHours } from "@/lib/crew/plan";
import { jobProfit, quoteRevenue } from "@/lib/crew/profit";
import { addCalendarDays, hoursInWindow, parseTorontoLocal, torontoWeek } from "@/lib/crew/time";
import { readLines, readSummary } from "@/lib/estimate/storage";
import { formatMoney, formatNumber } from "@/lib/format";
import { getI18n } from "@/lib/i18n/server";
import type { MessageKey } from "@/lib/i18n";
import { statusLabel } from "@/lib/labels";
import { prisma } from "@/lib/prisma";
import { deferToRequest } from "@/lib/request";

const statuses = ["DRAFT", "SUBMITTED", "SENT", "WON", "LOST"] as const;

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("dashboard.title") };
}

function roleKey(role: string): MessageKey {
  if (role === "FOREMAN") return "roles.FOREMAN";
  if (role === "EMPLOYEE") return "roles.EMPLOYEE";
  return "roles.ADMIN";
}

function weekFrom(value: string | undefined, now: Date) {
  if (value && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const noon = parseTorontoLocal(`${value}T12:00`);
    if (noon) return torontoWeek(noon);
  }

  return torontoWeek(now);
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ semaine?: string }>;
}) {
  await deferToRequest();
  const { t, locale } = await getI18n();
  const user = await requireUser();
  const query = await searchParams;
  const now = new Date();
  const admin = canSeeMoney(user.role);
  const jobs = await prisma.job.findMany({
    where: jobFilterFor(user),
    orderBy: { updatedAt: "desc" },
    include: { client: { select: { name: true } }, address: { select: { city: true } } },
  });
  const grouped = await prisma.job.groupBy({
    by: ["status"],
    where: jobFilterFor(user),
    _count: { _all: true },
  });
  const counts = new Map(grouped.map((row) => [row.status, row._count._all]));
  const openPunch = await prisma.timePunch.findFirst({
    where: { userId: user.id, endedAt: null },
    include: { job: { include: { client: { select: { name: true } } } } },
  });

  return (
    <main>
      <h1 className="text-3xl font-semibold tracking-tight">{t("dashboard.title")}</h1>
      <p className="mt-2 text-ink-soft">
        {t("dashboard.hello", { name: user.name })} · {t(roleKey(user.role))}
      </p>
      {openPunch ? (
        <p className="mt-4 rounded-md border border-line bg-card px-3 py-2 text-sm">
          <Link href={`/chantiers/${openPunch.jobId}`} className="font-semibold text-copper underline-offset-4 hover:underline">
            {t("crew.punchOut")} · {openPunch.job.client.name}
          </Link>
        </p>
      ) : null}
      {user.introTutorialSeen ? (
        <form action={replayIntroTutorial} className="mt-4">
          <button type="submit" className="text-sm font-semibold text-copper underline-offset-4 hover:underline">
            {t("crew.replay")}
          </button>
        </form>
      ) : null}
      {seesAllJobs(user.role) ? (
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
      ) : null}
      <section className="mt-10">
        <h2 className="text-lg font-semibold">{seesAllJobs(user.role) ? t("dashboard.recent") : t("dashboard.mine")}</h2>
        {jobs.length === 0 ? (
          <p className="mt-3 text-ink-soft">{seesAllJobs(user.role) ? t("dashboard.empty") : t("crew.noneAssigned")}</p>
        ) : (
          <ul className="mt-3 divide-y divide-line rounded-md border border-line bg-card">
            {jobs.slice(0, 8).map((job) => (
              <li key={job.id}>
                <Link href={`/chantiers/${job.id}`} className="block px-4 py-3 hover:bg-paper">
                  <span className="font-medium">{job.client.name}</span>
                  <span className="mt-1 block text-sm text-ink-soft">{job.address.city}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
      {admin ? <ProfitBoard locale={locale} weekLabel={weekFrom(query.semaine, now)} now={now} /> : null}
    </main>
  );
}

async function ProfitBoard({
  locale,
  weekLabel,
  now,
}: {
  locale: "fr" | "en";
  weekLabel: { start: Date; end: Date; label: string };
  now: Date;
}) {
  const { t } = await getI18n();
  const jobs = await prisma.job.findMany({
    include: {
      client: { select: { name: true } },
      submissions: { select: { pretaxCents: true, summaryJson: true, linesJson: true, createdAt: true } },
      punches: { include: { user: { select: { id: true, name: true, hourlyCostCents: true } } } },
      usedMaterials: { select: { quantity: true, unitCostCents: true } },
    },
  });
  const ranked = jobs
    .map((job) => {
      const latest = [...job.submissions].sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime())[0];
      const revenue = quoteRevenue({ contractCents: job.contractCents, submissions: job.submissions });
      const profit = jobProfit({
        revenueCents: revenue.cents,
        estimatedHours: estimatedLabourHours(readSummary(latest?.summaryJson), readLines(latest?.linesJson)),
        punches: job.punches.map((punch) => ({
          userId: punch.user.id,
          name: punch.user.name,
          hourlyCostCents: punch.user.hourlyCostCents,
          startedAt: punch.startedAt,
          endedAt: punch.endedAt,
        })),
        materials: job.usedMaterials,
        now,
      });
      return { id: job.id, name: job.client.name, ...profit };
    })
    .filter((job) => job.revenueCents > 0 || job.costCents > 0)
    .sort((left, right) => right.marginCents - left.marginCents);
  const people = await prisma.user.findMany({ where: { active: true }, orderBy: { name: "asc" } });
  const punches = await prisma.timePunch.findMany({
    where: { startedAt: { lt: weekLabel.end }, OR: [{ endedAt: null }, { endedAt: { gt: weekLabel.start } }] },
  });
  const current = torontoWeek(now);
  const previous = addCalendarDays(weekLabel.label, -7);
  const next = addCalendarDays(weekLabel.label, 7);

  return (
    <>
      <section className="mt-10">
        <h2 className="text-lg font-semibold">{t("profit.ranked")}</h2>
        <p className="mt-2 text-sm text-ink-soft">{t("dashboard.profitHint")}</p>
        {ranked.length === 0 ? (
          <p className="mt-3 text-ink-soft">{t("profit.none")}</p>
        ) : (
          <div className="mt-3 overflow-x-auto rounded-md border border-line bg-card">
            <table className="w-full min-w-[36rem] text-left text-sm">
              <thead className="border-b border-line text-ink-soft">
                <tr>
                  <th className="px-4 py-3 font-medium">{t("jobs.columnClient")}</th>
                  <th className="px-4 py-3 font-medium">{t("profit.margin")}</th>
                  <th className="px-4 py-3 font-medium">{t("profit.hours")}</th>
                </tr>
              </thead>
              <tbody>
                {ranked.map((job) => (
                  <tr key={job.id} className="border-b border-line last:border-0">
                    <td className="px-4 py-3">
                      <Link href={`/chantiers/${job.id}`} className="font-medium text-copper underline-offset-4 hover:underline">
                        {job.name}
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      {formatMoney(job.marginCents, locale)}
                      {job.marginPercent == null ? "" : ` · ${formatNumber(job.marginPercent, locale, 1)} %`}
                    </td>
                    <td className="px-4 py-3">
                      {formatNumber(job.estimatedHours, locale, 1)} / {formatNumber(job.actualHours, locale, 1)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <section className="mt-10">
        <h2 className="text-lg font-semibold">{t("profit.week", { date: weekLabel.label })}</h2>
        <div className="mt-3 flex flex-wrap gap-3 text-sm">
          <Link href={`/dashboard?semaine=${previous}`} className="font-semibold text-copper underline-offset-4 hover:underline">
            {t("profit.previous")}
          </Link>
          {weekLabel.start.getTime() < current.start.getTime() ? (
            <Link href={`/dashboard?semaine=${next}`} className="font-semibold text-copper underline-offset-4 hover:underline">
              {t("profit.next")}
            </Link>
          ) : null}
          <a href={withBasePath(`/api/paie?semaine=${weekLabel.label}`)} className="font-semibold text-copper underline-offset-4 hover:underline">
            {t("profit.export")}
          </a>
        </div>
        <ul className="mt-3 divide-y divide-line rounded-md border border-line bg-card">
          {people.map((person) => {
            const hours = punches
              .filter((punch) => punch.userId === person.id)
              .reduce((sum, punch) => sum + hoursInWindow(punch.startedAt, punch.endedAt, weekLabel.start, weekLabel.end, now), 0);
            return (
              <li key={person.id} className="flex items-center justify-between px-4 py-3 text-sm">
                <span>{person.name}</span>
                <span>{formatNumber(hours, locale, 2)}</span>
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}
