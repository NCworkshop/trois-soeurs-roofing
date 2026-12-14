import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  assignCrew,
  correctPunch,
  logWork,
  punchIn,
  punchOut,
  setContract,
  setMaterialCost,
} from "@/app/(app)/chantiers/crew-actions";
import { MailThread } from "@/components/mail-thread";
import { StatusBadge } from "@/components/status-badge";
import { jobFilterFor } from "@/lib/access";
import { requireUser } from "@/lib/auth";
import { withBasePath } from "@/lib/base-path";
import { canSeeMoney } from "@/lib/crew/roles";
import { estimatedLabourHours, materialLines } from "@/lib/crew/plan";
import { jobProfit, quoteRevenue } from "@/lib/crew/profit";
import { centsToInput, formatTorontoInput } from "@/lib/crew/time";
import { lineCopy, type LineCode } from "@/lib/estimate/lines";
import { readLines, readSummary } from "@/lib/estimate/storage";
import { formatDateTime, formatMoney, formatNumber } from "@/lib/format";
import { getI18n } from "@/lib/i18n/server";
import { jobTypeLabel, priorityLabel } from "@/lib/labels";
import { syncMailboxIfStale } from "@/lib/mail/sync";
import { prisma } from "@/lib/prisma";
import { deferToRequest } from "@/lib/request";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("jobs.detail") };
}

const notices = {
  entree: "crew.punchedIn",
  sortie: "crew.punchedOut",
  travail: "crew.workSaved",
  equipe: "crew.assignSaved",
  contrat: "profit.contractSaved",
  pointage: "profit.punchSaved",
  cout: "profit.costSaved",
  deja: "crew.alreadyIn",
  pasentree: "crew.notIn",
  erreurTravail: "crew.workEmpty",
  materiau: "crew.materialError",
  photo: "crew.photoError",
  contratInvalide: "profit.contractInvalid",
  pointageInvalide: "profit.punchInvalid",
  coutInvalide: "profit.costInvalid",
} as const;

const avisKeys = ["entree", "sortie", "travail", "equipe", "contrat", "pointage", "cout"] as const;
const erreurKeys = {
  deja: notices.deja,
  pasentree: notices.pasentree,
  travail: notices.erreurTravail,
  materiau: notices.materiau,
  photo: notices.photo,
  contrat: notices.contratInvalide,
  pointage: notices.pointageInvalide,
  cout: notices.coutInvalide,
} as const;

function photoSrc(photo: { id: string; url: string }): string {
  if (photo.url.startsWith("local/")) return withBasePath(`/api/photos/${photo.id}`);
  return photo.url;
}

function mapsHref(address: { street: string; city: string; postalCode: string; latitude: number | null; longitude: number | null }): string {
  if (address.latitude != null && address.longitude != null) {
    return `https://www.google.com/maps/search/?api=1&query=${address.latitude},${address.longitude}`;
  }

  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${address.street}, ${address.city} ${address.postalCode}`)}`;
}

function auditText(raw: string, locale: "fr" | "en"): string {
  try {
    const parsed = JSON.parse(raw) as { startedAt?: string; endedAt?: string | null };
    const start = parsed.startedAt ? formatDateTime(new Date(parsed.startedAt), locale) : "";
    const end = parsed.endedAt ? formatDateTime(new Date(parsed.endedAt), locale) : "—";
    return `${start} → ${end}`;
  } catch {
    return "";
  }
}

export default async function JobDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ envoye?: string; courriel?: string; avis?: string; erreur?: string }>;
}) {
  await deferToRequest();
  const { t, locale } = await getI18n();
  const user = await requireUser();
  const admin = canSeeMoney(user.role);
  const { id } = await params;
  const query = await searchParams;
  if (admin) await syncMailboxIfStale();
  const job = await prisma.job.findFirst({
    where: { id, ...jobFilterFor(user) },
    include: {
      client: true,
      address: true,
      photos: { orderBy: { createdAt: "asc" } },
      submissions: { orderBy: { createdAt: "desc" } },
      workLogs: { orderBy: { createdAt: "desc" }, include: { user: { select: { name: true } }, materials: true } },
      assignments: true,
    },
  });

  if (!job) notFound();

  const punches = await prisma.timePunch.findMany({
    where: { jobId: job.id, ...(user.role === "EMPLOYEE" ? { userId: user.id } : {}) },
    orderBy: { startedAt: "desc" },
    include: {
      user: { select: { name: true, hourlyCostCents: true } },
      audits: { orderBy: { createdAt: "desc" }, include: { actor: { select: { name: true } } } },
    },
  });
  const openMine = await prisma.timePunch.findFirst({
    where: { userId: user.id, endedAt: null },
    include: { job: { include: { client: { select: { name: true } } } } },
  });
  const latestWithLines = job.submissions.find((item) => readLines(item.linesJson).length > 0);
  const lines = readLines(latestWithLines?.linesJson);
  const planned = materialLines(lines).flatMap((line) => {
    if (!(line.code in lineCopy)) return [];
    const copy = lineCopy[line.code as LineCode];
    return [{ code: line.code, quantity: line.quantity, label: t(copy.label), unit: t(copy.unit) }];
  });
  const used = admin
    ? await prisma.usedMaterial.findMany({ where: { jobId: job.id }, orderBy: { createdAt: "desc" }, include: { user: { select: { name: true } } } })
    : job.workLogs.flatMap((log) => log.materials.map((item) => ({ ...item, user: log.user })));
  const crew = admin ? await prisma.user.findMany({ where: { active: true }, orderBy: { name: "asc" } }) : [];
  const assigned = new Set(job.assignments.map((item) => item.userId));
  const avis = avisKeys.find((key) => key === query.avis);
  const erreur = (Object.keys(erreurKeys) as Array<keyof typeof erreurKeys>).find((key) => key === query.erreur);
  const revenue = quoteRevenue({ contractCents: job.contractCents, submissions: job.submissions });
  const profit = admin
    ? jobProfit({
        revenueCents: revenue.cents,
        estimatedHours: estimatedLabourHours(readSummary(job.submissions[0]?.summaryJson), lines),
        punches: punches.map((punch) => ({
          userId: punch.userId,
          name: punch.user.name,
          hourlyCostCents: punch.user.hourlyCostCents,
          startedAt: punch.startedAt,
          endedAt: punch.endedAt,
        })),
        materials: used.map((item) => ({ quantity: item.quantity, unitCostCents: "unitCostCents" in item ? item.unitCostCents : 0 })),
        now: new Date(),
      })
    : null;
  const messages = admin ? await prisma.mailMessage.findMany({ where: { clientId: job.clientId }, orderBy: { sentAt: "asc" } }) : [];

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
      {avis ? <p role="status" className="mt-4 rounded-md border border-line bg-card px-3 py-2 text-sm">{t(notices[avis])}</p> : null}
      {erreur ? <p role="alert" className="mt-4 rounded-md border border-line bg-card px-3 py-2 text-sm text-copper">{t(erreurKeys[erreur])}</p> : null}
      {query.envoye === "1" && admin ? (
        <p role="status" className="mt-4 rounded-md border border-line bg-card px-3 py-2 text-sm">
          {query.courriel === "manuel" ? t("mail.sentStub") : t("quote.sent")}
        </p>
      ) : null}
      {admin ? (
        <p className="mt-6">
          <Link href={`/chantiers/${job.id}/soumission`} className="inline-block rounded-md bg-copper px-4 py-2 text-sm font-semibold text-white">
            {t("quote.generate")}
          </Link>
        </p>
      ) : null}
      <section className="mt-8">
        {openMine && openMine.jobId !== job.id ? (
          <p className="mb-4 text-sm">
            {t("crew.openElsewhere")}{" "}
            <Link href={`/chantiers/${openMine.jobId}`} className="font-semibold text-copper underline-offset-4 hover:underline">
              {t("crew.goThere")}
            </Link>
          </p>
        ) : (
          <form action={openMine?.jobId === job.id ? punchOut : punchIn}>
            <input type="hidden" name="jobId" value={job.id} />
            <button type="submit" data-assistant={openMine?.jobId === job.id ? "punch-out" : "punch-in"} className="min-h-14 w-full rounded-md bg-copper px-4 text-lg font-semibold text-white sm:w-auto">
              {openMine?.jobId === job.id ? t("crew.punchOut") : t("crew.punchIn")}
            </button>
          </form>
        )}
        {openMine?.jobId === job.id ? <p className="mt-2 text-sm text-ink-soft">{t("crew.openSince", { time: formatDateTime(openMine.startedAt, locale) })}</p> : null}
      </section>
      <dl className="mt-8 grid gap-4 sm:grid-cols-2">
        <div>
          <dt className="text-sm text-ink-soft">{t("jobs.columnAddress")}</dt>
          <dd className="mt-1">
            {job.address.street}, {job.address.city} {job.address.postalCode}
            <a href={mapsHref(job.address)} className="mt-1 block text-sm font-semibold text-copper underline-offset-4 hover:underline" target="_blank" rel="noreferrer">
              {t("crew.map")}
            </a>
          </dd>
        </div>
        <Item label={t("jobs.type")} value={jobTypeLabel(job.type, t)} />
        <Item label={t("jobs.priority")} value={priorityLabel(job.priority, t)} />
        <Item label={t("jobs.phone")} value={job.client.phone} />
        {admin ? <Item label={t("jobs.email")} value={job.client.email} /> : null}
      </dl>
      <section className="mt-8">
        <h2 className="text-lg font-semibold">{t("jobs.description")}</h2>
        <p className="mt-2 max-w-2xl whitespace-pre-wrap leading-relaxed">{job.description}</p>
      </section>
      <section className="mt-8">
        <h2 className="text-lg font-semibold">{t("crew.materialsNeeded")}</h2>
        {planned.length === 0 ? (
          <p className="mt-3 text-ink-soft">{t("crew.noMaterials")}</p>
        ) : (
          <ul className="mt-3 divide-y divide-line rounded-md border border-line bg-card">
            {planned.map((item) => (
              <li key={item.code} className="flex justify-between gap-3 px-4 py-3 text-sm">
                <span>{item.label}</span>
                <span>
                  {formatNumber(item.quantity, locale, 1)} {item.unit}
                </span>
              </li>
            ))}
          </ul>
        )}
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
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="mt-8 max-w-xl">
        <h2 className="text-lg font-semibold">{t("crew.workTitle")}</h2>
        <form action={logWork} className="mt-3 space-y-3">
          <input type="hidden" name="jobId" value={job.id} />
          <label className="block text-sm font-medium">
            {t("crew.workBody")}
            <textarea name="body" data-assistant="work-body" required rows={3} className="mt-1 w-full rounded-md border border-line bg-white px-3 py-2" />
          </label>
          <label className="block text-sm font-medium">
            {t("crew.photo")}
            <input name="photo" type="file" accept="image/*" capture="environment" className="mt-1 block w-full text-sm" />
          </label>
          <label className="block text-sm font-medium">
            {t("crew.material")}
            <select name="lineCode" defaultValue="" className="mt-1 w-full rounded-md border border-line bg-white px-3 py-2">
              <option value="">{t("crew.materialNone")}</option>
              {planned.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.label}
                </option>
              ))}
              <option value="other">{t("crew.materialOther")}</option>
            </select>
          </label>
          <label className="block text-sm font-medium">
            {t("crew.materialName")}
            <input name="customName" className="mt-1 w-full rounded-md border border-line bg-white px-3 py-2" />
          </label>
          <label className="block text-sm font-medium">
            {t("crew.quantity")}
            <input name="quantity" inputMode="decimal" className="mt-1 w-full rounded-md border border-line bg-white px-3 py-2" />
          </label>
          <button type="submit" data-assistant="work-save" className="rounded-md bg-copper px-4 py-2 text-sm font-semibold text-white">
            {t("crew.workSave")}
          </button>
        </form>
        {job.workLogs.length === 0 ? (
          <p className="mt-4 text-ink-soft">{t("crew.noLogs")}</p>
        ) : (
          <ul className="mt-4 space-y-3">
            {job.workLogs.map((log) => (
              <li key={log.id} className="rounded-md border border-line bg-card px-4 py-3 text-sm">
                <p className="font-medium">{log.user.name}</p>
                <p className="mt-1 whitespace-pre-wrap">{log.body}</p>
                <p className="mt-1 text-ink-soft">{formatDateTime(log.createdAt, locale)}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="mt-8">
        <h2 className="text-lg font-semibold">{t("crew.materialsUsed")}</h2>
        {used.length === 0 ? (
          <p className="mt-3 text-ink-soft">{t("crew.noUsed")}</p>
        ) : (
          <ul className="mt-3 space-y-3">
            {used.map((item) => (
              <li key={item.id} className="rounded-md border border-line bg-card px-4 py-3 text-sm">
                <p>
                  {item.name} · {formatNumber(item.quantity, locale, 1)} {item.unit}
                </p>
                {admin && "unitCostCents" in item ? (
                  <form action={setMaterialCost} className="mt-2 flex flex-wrap items-end gap-2">
                    <input type="hidden" name="materialId" value={item.id} />
                    <label className="text-sm">
                      {t("profit.unitCost")}
                      <input name="unitCost" defaultValue={centsToInput(item.unitCostCents)} inputMode="decimal" className="mt-1 block rounded-md border border-line bg-white px-3 py-2" />
                    </label>
                    <button type="submit" className="rounded-md border border-line px-3 py-2 text-sm font-semibold">
                      {t("profit.costSave")}
                    </button>
                  </form>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="mt-8">
        <h2 className="text-lg font-semibold">{t("profit.punches")}</h2>
        {punches.length === 0 ? (
          <p className="mt-3 text-ink-soft">{t("profit.noPunches")}</p>
        ) : (
          <ul className="mt-3 space-y-3">
            {punches.map((punch) => (
              <li key={punch.id} className="rounded-md border border-line bg-card px-4 py-3 text-sm">
                <p className="font-medium">{punch.user.name}</p>
                {admin ? (
                  <form action={correctPunch} className="mt-2 grid gap-2 sm:grid-cols-2">
                    <input type="hidden" name="punchId" value={punch.id} />
                    <label>
                      {t("profit.start")}
                      <input type="datetime-local" name="startedAt" required defaultValue={formatTorontoInput(punch.startedAt)} className="mt-1 block w-full rounded-md border border-line bg-white px-3 py-2" />
                    </label>
                    <label>
                      {t("profit.end")}
                      <input type="datetime-local" name="endedAt" defaultValue={punch.endedAt ? formatTorontoInput(punch.endedAt) : ""} className="mt-1 block w-full rounded-md border border-line bg-white px-3 py-2" />
                    </label>
                    <button type="submit" className="w-fit rounded-md border border-line px-3 py-2 text-sm font-semibold">
                      {t("profit.correct")}
                    </button>
                  </form>
                ) : (
                  <p className="mt-1 text-ink-soft">
                    {formatDateTime(punch.startedAt, locale)} → {punch.endedAt ? formatDateTime(punch.endedAt, locale) : t("profit.open")}
                  </p>
                )}
                {admin && punch.audits
                  ? punch.audits.map((audit) => (
                      <p key={audit.id} className="mt-2 text-ink-soft">
                        {t("profit.audit")} {formatDateTime(audit.createdAt, locale)} {t("profit.by", { name: audit.actor.name })}: {auditText(audit.beforeJson, locale)} → {auditText(audit.afterJson, locale)}
                      </p>
                    ))
                  : null}
              </li>
            ))}
          </ul>
        )}
      </section>
      {admin && profit ? (
        <section className="mt-10 max-w-xl">
          <h2 className="text-lg font-semibold">{t("profit.title")}</h2>
          <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
            <Item label={t("profit.revenue")} value={`${formatMoney(profit.revenueCents, locale)} · ${revenue.source === "contract" ? t("profit.fromContract") : revenue.source === "quote" ? t("profit.fromQuote") : t("profit.none")}`} />
            <Item label={t("profit.labour")} value={formatMoney(profit.labourCents, locale)} />
            <Item label={t("profit.materials")} value={formatMoney(profit.materialCents, locale)} />
            <Item label={t("profit.cost")} value={formatMoney(profit.costCents, locale)} />
            <Item label={t("profit.margin")} value={profit.marginPercent == null ? formatMoney(profit.marginCents, locale) : `${formatMoney(profit.marginCents, locale)} · ${formatNumber(profit.marginPercent, locale, 1)} %`} />
            <Item label={t("profit.hours")} value={`${formatNumber(profit.estimatedHours, locale, 1)} / ${formatNumber(profit.actualHours, locale, 1)}`} />
          </dl>
          {profit.zeroRateNames.map((name) => (
            <p key={name} className="mt-2 text-sm text-copper">{t("profit.zeroRate", { name })}</p>
          ))}
          <form action={setContract} className="mt-4 space-y-2">
            <input type="hidden" name="jobId" value={job.id} />
            <label className="block text-sm font-medium">
              {t("profit.contract")}
              <input name="amount" inputMode="decimal" defaultValue={job.contractCents == null ? "" : centsToInput(job.contractCents)} className="mt-1 w-full rounded-md border border-line bg-white px-3 py-2" />
            </label>
            <p className="text-sm text-ink-soft">{t("profit.contractHint")}</p>
            <button type="submit" className="rounded-md border border-line px-3 py-2 text-sm font-semibold">
              {t("profit.contractSave")}
            </button>
          </form>
          <form action={assignCrew} className="mt-6">
            <input type="hidden" name="jobId" value={job.id} />
            <h3 className="text-sm font-semibold">{t("crew.assigned")}</h3>
            {crew.length === 0 ? <p className="mt-2 text-sm text-ink-soft">{t("crew.noCrew")}</p> : null}
            <ul className="mt-2 space-y-2">
              {crew.map((member) => (
                <li key={member.id}>
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" name="userId" value={member.id} defaultChecked={assigned.has(member.id)} />
                    {member.name}
                  </label>
                </li>
              ))}
            </ul>
            <button type="submit" className="mt-3 rounded-md bg-copper px-3 py-2 text-sm font-semibold text-white">
              {t("crew.assignSave")}
            </button>
          </form>
        </section>
      ) : null}
      {admin ? <MailThread messages={messages} clientId={job.clientId} jobId={job.id} /> : null}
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
