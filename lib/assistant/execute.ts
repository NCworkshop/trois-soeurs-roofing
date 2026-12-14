import "server-only";

import { calculateEstimate, priceLines, type EstimateLine, type Material } from "@/lib/estimate/calculate";
import { SQFT_PER_M2 } from "@/lib/estimate/geometry";
import { lineCopy } from "@/lib/estimate/lines";
import { getSettings } from "@/lib/settings";
import type { StoredAnswers, StoredMeasurement } from "@/lib/estimate/storage";
import { formatMoney } from "@/lib/format";
import type { Locale } from "@/lib/i18n";
import { sendMailboxMessage } from "@/lib/mail/sync";
import { prisma } from "@/lib/prisma";
import { normalizePostalCode, validEmail } from "@/lib/postal";
import type { AssistantLocale } from "./session-config";

type ToolResult = {
  status: "ok" | "needs_confirmation" | "confirmed" | "cancelled" | "error";
  summary: string;
  confirmationId?: string;
};

const MATERIALS: Material[] = ["shingle", "elastomer", "tpo", "metal"];
const PENDING_MS = 10 * 60 * 1000;

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function num(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function bool(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function localeOf(locale: AssistantLocale): Locale {
  return locale;
}

async function remember(kind: string, payload: unknown): Promise<string> {
  const row = await prisma.aiPendingAction.create({
    data: {
      kind,
      payloadJson: JSON.stringify(payload),
      expiresAt: new Date(Date.now() + PENDING_MS),
    },
  });

  return row.id;
}

export async function executeTool(name: string, rawArgs: unknown, locale: AssistantLocale): Promise<ToolResult> {
  const args = record(rawArgs);

  try {
    if (name === "search_clients") return searchClients(text(args.query), locale);
    if (name === "search_jobs") return searchJobs(text(args.query), text(args.status), locale);
    if (name === "read_quote_total") return readQuote(text(args.submissionId), text(args.jobId), locale);
    if (name === "prepare_quote") return prepareQuote(args, locale);
    if (name === "prepare_adjustment") return prepareAdjustment(args, locale);
    if (name === "prepare_send") return prepareSend(text(args.submissionId), locale);
    if (name === "confirm_pending") return confirmPending(text(args.confirmationId), locale);
    if (name === "cancel_pending") return cancelPending(text(args.confirmationId), locale);
    return { status: "error", summary: locale === "en" ? "Unknown tool." : "Outil inconnu." };
  } catch {
    return { status: "error", summary: locale === "en" ? "The tool failed." : "L'outil a échoué." };
  }
}

async function searchClients(query: string, locale: AssistantLocale): Promise<ToolResult> {
  if (query.length < 2) {
    return { status: "error", summary: locale === "en" ? "Say a name or an email." : "Dites un nom ou un courriel." };
  }

  const clients = await prisma.client.findMany({
    where: {
      OR: [
        { name: { contains: query } },
        { email: { contains: query.toLowerCase() } },
        { phone: { contains: query } },
        { addresses: { some: { city: { contains: query } } } },
      ],
    },
    include: { addresses: { take: 1 } },
    take: 5,
  });
  const lines = clients.map((client) => `${client.name} (${client.id}) ${client.email} ${client.addresses[0]?.city ?? ""}`);

  return {
    status: "ok",
    summary: lines.length
      ? lines.join("; ")
      : locale === "en"
        ? "No client matches."
        : "Aucun client ne correspond.",
  };
}

async function searchJobs(query: string, status: string, locale: AssistantLocale): Promise<ToolResult> {
  const allowed = ["DRAFT", "SUBMITTED", "SENT", "WON", "LOST"] as const;
  const jobStatus = allowed.find((item) => item === status);
  const jobs = await prisma.job.findMany({
    where: {
      ...(jobStatus ? { status: jobStatus } : {}),
      ...(query
        ? {
            OR: [
              { client: { name: { contains: query } } },
              { address: { city: { contains: query } } },
              { description: { contains: query } },
            ],
          }
        : {}),
    },
    include: { client: true, address: true },
    orderBy: { updatedAt: "desc" },
    take: 5,
  });
  const lines = jobs.map((job) => `${job.client.name}, ${job.address.city}, ${job.status} (${job.id})`);

  return {
    status: "ok",
    summary: lines.length ? lines.join("; ") : locale === "en" ? "No job matches." : "Aucun chantier ne correspond.",
  };
}

async function readQuote(submissionId: string, jobId: string, locale: AssistantLocale): Promise<ToolResult> {
  const submission = submissionId
    ? await prisma.submission.findUnique({ where: { id: submissionId }, include: { job: { include: { client: true } } } })
    : jobId
      ? await prisma.submission.findFirst({
          where: { jobId },
          orderBy: { createdAt: "desc" },
          include: { job: { include: { client: true } } },
        })
      : null;

  if (!submission) {
    return { status: "error", summary: locale === "en" ? "No quote was found." : "Aucune soumission trouvée." };
  }

  const money = (cents: number | null) => (cents == null ? "—" : formatMoney(cents, localeOf(locale)));
  const pretax = money(submission.pretaxCents);
  const total =
    submission.pretaxCents == null
      ? "—"
      : formatMoney(Math.round(submission.pretaxCents * 1.14975), localeOf(locale));

  return {
    status: "ok",
    summary:
      locale === "en"
        ? `${submission.job.client.name}. Pre-tax ${pretax}. Approximate total with Quebec taxes ${total}. Id ${submission.id}.`
        : `${submission.job.client.name}. Hors taxes ${pretax}. Total approximatif avec les taxes du Québec ${total}. Id ${submission.id}.`,
  };
}

function quoteInput(args: Record<string, unknown>, locale: AssistantLocale): { error: string } | { data: Record<string, unknown> } {
  const material = MATERIALS.find((item) => item === text(args.material));
  const area = num(args.area);
  const pitchRise = num(args.pitchRise);
  const faces = num(args.faces);

  if (!material || area == null || area <= 0 || pitchRise == null || pitchRise < 0 || pitchRise > 24 || faces == null || faces < 1 || faces > 40) {
    return { error: locale === "en" ? "Area, pitch, faces and material are required." : "La superficie, la pente, les versants et le revêtement sont requis." };
  }

  return { data: args };
}

async function prepareQuote(args: Record<string, unknown>, locale: AssistantLocale): Promise<ToolResult> {
  const parsed = quoteInput(args, locale);

  if ("error" in parsed) return { status: "error", summary: parsed.error };

  const jobId = text(args.jobId);
  const who = jobId
    ? ((await prisma.job.findUnique({ where: { id: jobId }, include: { client: true } }))?.client.name ?? jobId)
    : text(args.clientName);

  if (!jobId && (!who || !validEmail(text(args.email)) || !text(args.street) || !text(args.city))) {
    return {
      status: "error",
      summary: locale === "en" ? "For a new job, say the name, email, street and city." : "Pour un nouveau chantier, dites le nom, le courriel, la rue et la ville.",
    };
  }

  const confirmationId = await remember("quote", args);
  const summary =
    locale === "en"
      ? `Quote prepared for ${who}, ${text(args.material)}, ${num(args.area)} ${text(args.areaUnit) === "m2" ? "square metres" : "square feet"}, pitch ${num(args.pitchRise)}/12. Not saved.`
      : `Soumission préparée pour ${who}, ${text(args.material)}, ${num(args.area)} ${text(args.areaUnit) === "m2" ? "m²" : "pi²"}, pente ${num(args.pitchRise)}/12. Pas encore enregistrée.`;

  return { status: "needs_confirmation", confirmationId, summary };
}

async function prepareAdjustment(args: Record<string, unknown>, locale: AssistantLocale): Promise<ToolResult> {
  const submissionId = text(args.submissionId);
  const submission = await prisma.submission.findUnique({ where: { id: submissionId } });

  if (!submission || submission.sentAt) {
    return { status: "error", summary: locale === "en" ? "That quote cannot be edited." : "Cette soumission ne peut pas être modifiée." };
  }

  const confirmationId = await remember("adjustment", args);

  return {
    status: "needs_confirmation",
    confirmationId,
    summary: locale === "en" ? "Price adjustment prepared. Not saved." : "Ajustement de prix préparé. Pas encore enregistré.",
  };
}

async function prepareSend(submissionId: string, locale: AssistantLocale): Promise<ToolResult> {
  const submission = await prisma.submission.findUnique({
    where: { id: submissionId },
    include: { job: { include: { client: true } } },
  });

  if (!submission) return { status: "error", summary: locale === "en" ? "No quote was found." : "Aucune soumission trouvée." };

  const confirmationId = await remember("send", { submissionId });

  return {
    status: "needs_confirmation",
    confirmationId,
    summary:
      locale === "en"
        ? `Ready to email ${submission.job.client.name}. Not sent.`
        : `Prêt à envoyer à ${submission.job.client.name}. Pas encore envoyé.`,
  };
}

async function cancelPending(confirmationId: string, locale: AssistantLocale): Promise<ToolResult> {
  await prisma.aiPendingAction.deleteMany({ where: { id: confirmationId } });

  return { status: "cancelled", summary: locale === "en" ? "Cancelled. Nothing was saved." : "Annulé. Rien n'a été enregistré." };
}

export async function confirmPending(confirmationId: string, locale: AssistantLocale): Promise<ToolResult> {
  const pending = await prisma.aiPendingAction.findUnique({ where: { id: confirmationId } });

  if (!pending || pending.expiresAt.getTime() < Date.now()) {
    return { status: "error", summary: locale === "en" ? "That confirmation expired." : "Cette confirmation a expiré." };
  }

  const payload = record(JSON.parse(pending.payloadJson) as unknown);
  let summary: string;

  if (pending.kind === "quote") summary = await applyQuote(payload, locale);
  else if (pending.kind === "adjustment") summary = await applyAdjustment(payload, locale);
  else if (pending.kind === "send") summary = await applySend(text(payload.submissionId), locale);
  else summary = locale === "en" ? "Nothing to apply." : "Rien à appliquer.";

  await prisma.aiPendingAction.deleteMany({ where: { id: confirmationId } });

  return { status: "confirmed", confirmationId, summary };
}

async function applyQuote(args: Record<string, unknown>, locale: AssistantLocale): Promise<string> {
  const material = MATERIALS.find((item) => item === text(args.material));
  const area = num(args.area) ?? 0;
  const pitchRise = num(args.pitchRise) ?? 0;
  const faces = Math.round(num(args.faces) ?? 1);
  const unit = text(args.areaUnit) === "m2" ? "m2" : "sqft";
  const plan = unit === "m2" ? area * SQFT_PER_M2 : area;

  if (!material) return locale === "en" ? "Material missing." : "Revêtement manquant.";

  let jobId = text(args.jobId);
  let clientId = "";

  if (!jobId) {
    const postal = normalizePostalCode(text(args.postalCode));

    if (!postal) return locale === "en" ? "The postal code is invalid." : "Le code postal est invalide.";

    const client = await prisma.client.create({
      data: {
        name: text(args.clientName),
        email: text(args.email).toLowerCase(),
        phone: text(args.phone) || "—",
      },
    });
    const address = await prisma.address.create({
      data: { street: text(args.street), city: text(args.city), postalCode: postal, clientId: client.id },
    });
    const job = await prisma.job.create({
      data: {
        type: "REPLACEMENT",
        description: text(args.description) || (locale === "en" ? "Quote dictated to the assistant." : "Soumission dictée à l'assistant."),
        clientId: client.id,
        addressId: address.id,
      },
    });
    jobId = job.id;
    clientId = client.id;
  } else {
    const job = await prisma.job.findUnique({ where: { id: jobId } });

    if (!job) return locale === "en" ? "Job not found." : "Chantier introuvable.";

    clientId = job.clientId;
  }

  const answers: StoredAnswers = {
    version: 1,
    material,
    tearOffLayers: Math.min(6, Math.max(0, Math.round(num(args.tearOffLayers) ?? 0))),
    storeys: num(args.storeys) === 2 || num(args.storeys) === 3 ? (num(args.storeys) as 2 | 3) : 1,
    pitchRise,
    chimneys: Math.max(0, Math.round(num(args.chimneys) ?? 0)),
    skylights: Math.max(0, Math.round(num(args.skylights) ?? 0)),
    vents: Math.max(0, Math.round(num(args.vents) ?? 0)),
    dripEdge: bool(args.dripEdge, true),
    ventilation: bool(args.ventilation, false),
    container: bool(args.container, false),
    permit: bool(args.permit, false),
  };
  const measurement: StoredMeasurement = {
    version: 1,
    source: "manual",
    failure: null,
    latitude: null,
    longitude: null,
    imageryQuality: null,
    imageryDate: null,
    segments: [],
    planAreaSqFt: plan,
    solarSurfaceSqFt: 0,
    suggestedPitchRise: pitchRise,
    areaInput: area,
    areaUnit: unit,
    pitchRise,
    faces,
    ring: null,
  };
  const pricing = (await getSettings()).pricing;
  const result = calculateEstimate(
    {
      source: "manual",
      planAreaSqFt: plan,
      solarSurfaceSqFt: 0,
      suggestedPitchRise: pitchRise,
      pitchRise,
      faces,
      material,
      tearOffLayers: answers.tearOffLayers,
      storeys: answers.storeys,
      chimneys: answers.chimneys,
      skylights: answers.skylights,
      vents: answers.vents,
      dripEdge: answers.dripEdge,
      ventilation: answers.ventilation,
      container: answers.container,
      permit: answers.permit,
    },
    pricing,
  );
  const submission = await prisma.submission.create({
    data: {
      jobId,
      mode: "automatic",
      measurementJson: JSON.stringify(measurement),
      answersJson: JSON.stringify(answers),
      summaryJson: JSON.stringify(result.summary),
      linesJson: JSON.stringify(result.lines),
      marginPercent: result.marginPercent,
      pretaxCents: result.pretaxCents,
    },
  });

  return locale === "en"
    ? `Saved. Pre-tax ${formatMoney(result.pretaxCents, "en")}. Quote ${submission.id}. Client ${clientId}.`
    : `Enregistrée. Hors taxes ${formatMoney(result.pretaxCents, "fr")}. Soumission ${submission.id}.`;
}

async function applyAdjustment(args: Record<string, unknown>, locale: AssistantLocale): Promise<string> {
  const submission = await prisma.submission.findUnique({ where: { id: text(args.submissionId) } });

  if (!submission || submission.sentAt) return locale === "en" ? "That quote cannot be edited." : "Cette soumission ne peut pas être modifiée.";

  const current = JSON.parse(submission.linesJson) as EstimateLine[];
  const edits = Array.isArray(args.lines) ? args.lines : [];
  const lines = current.map((line) => {
    const edit = edits.map(record).find((item) => text(item.code) === line.code);

    if (!edit || !(line.code in lineCopy)) return line;

    const quantity = num(edit.quantity);
    const dollars = num(edit.unitPriceDollars);

    return {
      ...line,
      quantity: quantity != null && quantity >= 0 ? quantity : line.quantity,
      unitPriceCents: dollars != null && dollars >= 0 ? Math.round(dollars * 100) : line.unitPriceCents,
    };
  });
  const margin = num(args.marginPercent);
  const priced = priceLines(lines, margin != null ? margin : submission.marginPercent);

  await prisma.submission.update({
    where: { id: submission.id },
    data: {
      linesJson: JSON.stringify(priced.lines),
      marginPercent: priced.marginPercent,
      pretaxCents: priced.pretaxCents,
    },
  });

  return locale === "en"
    ? `Updated. Pre-tax ${formatMoney(priced.pretaxCents, "en")}.`
    : `Mise à jour. Hors taxes ${formatMoney(priced.pretaxCents, "fr")}.`;
}

async function applySend(submissionId: string, locale: AssistantLocale): Promise<string> {
  const submission = await prisma.submission.findUnique({
    where: { id: submissionId },
    include: { job: { include: { client: true, address: true } } },
  });

  if (!submission) return locale === "en" ? "No quote was found." : "Aucune soumission trouvée.";

  const { job } = submission;
  const amount = submission.pretaxCents == null ? "—" : formatMoney(submission.pretaxCents, localeOf(locale));
  const subject = locale === "en" ? `Quote — ${job.client.name}` : `Soumission — ${job.client.name}`;
  const textBody = [
    subject,
    `${job.address.street}, ${job.address.city}`,
    locale === "en" ? `Pre-tax ${amount}` : `Hors taxes ${amount}`,
    job.description,
  ].join("\n");
  const via = await sendMailboxMessage({
    to: job.client.email,
    subject,
    text: textBody,
    pdfUrl: submission.pdfUrl,
    clientId: job.clientId,
    jobId: job.id,
    submissionId: submission.id,
  });
  const nextStatus = job.status === "DRAFT" || job.status === "SUBMITTED" ? "SENT" : job.status;

  await prisma.$transaction([
    prisma.submission.update({ where: { id: submission.id }, data: { sentAt: new Date(), emailTo: job.client.email } }),
    prisma.job.update({ where: { id: job.id }, data: { status: nextStatus } }),
  ]);

  if (via === "stub") {
    return locale === "en"
      ? "Marked sent, but no mailbox is connected, so the message was not delivered."
      : "Marquée envoyée, mais aucune boîte n'est connectée : le message n'a pas été transmis.";
  }

  return locale === "en" ? `Sent to ${job.client.email}.` : `Envoyée à ${job.client.email}.`;
}
