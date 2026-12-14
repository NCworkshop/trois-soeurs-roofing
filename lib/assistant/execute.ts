import "server-only";

import { canSeeJob, jobFilterFor } from "@/lib/access";
import { createMember, updateMember } from "@/app/(app)/equipe/actions";
import { logWork, punchIn, punchOut } from "@/app/(app)/chantiers/crew-actions";
import { centsToInput } from "@/lib/crew/time";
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
import { navigationAllowed, targetAllowed, toolAllowed, toolNeedsConfirm } from "./policy";
import { isSecretSettingKey, secretFocus, settingsUpdateSummary, splitSettingFields } from "./settings-change";
import { applySettingsUpdate, readSettingsSummary } from "./settings-actions";
import type { AssistantLocale } from "./session-config";
import type { UiCommand } from "@/components/assistant-ui";

export type AssistantActor = { id: string; role: string };

type ToolResult = {
  status: "ok" | "needs_confirmation" | "confirmed" | "cancelled" | "error";
  summary: string;
  confirmationId?: string;
  ui?: UiCommand;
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

async function remember(kind: string, payload: unknown, actorId: string): Promise<string> {
  const body = record(payload);
  body.actorId = actorId;
  const row = await prisma.aiPendingAction.create({
    data: {
      kind,
      payloadJson: JSON.stringify(body),
      expiresAt: new Date(Date.now() + PENDING_MS),
    },
  });

  return row.id;
}

function denied(locale: AssistantLocale): ToolResult {
  return { status: "error", summary: locale === "en" ? "That action is not allowed for this role." : "Cette action n'est pas permise pour votre rôle." };
}

function redirectTarget(error: unknown): string | null {
  if (typeof error !== "object" || error === null || !("digest" in error)) return null;
  const digest = String((error as { digest?: unknown }).digest);
  if (!digest.startsWith("NEXT_REDIRECT")) return null;
  return digest.split(";")[2] ?? null;
}

async function runForm(action: (form: FormData) => Promise<unknown>, form: FormData): Promise<string | null> {
  try {
    await action(form);
    return null;
  } catch (error) {
    const target = redirectTarget(error);
    if (target) return target;
    throw error;
  }
}

export async function executeTool(name: string, rawArgs: unknown, locale: AssistantLocale, actor: AssistantActor): Promise<ToolResult> {
  const args = record(rawArgs);

  try {
    if (!toolAllowed(actor.role, name)) return denied(locale);
    if (name === "confirm_pending") {
      return { status: "error", summary: locale === "en" ? "Tap Confirmer on the screen." : "Appuyez sur Confirmer à l'écran." };
    }
    if (name === "search_clients") return searchClients(text(args.query), locale);
    if (name === "search_jobs") return searchJobs(text(args.query), text(args.status), locale, actor);
    if (name === "read_quote_total") return readQuote(text(args.submissionId), text(args.jobId), locale);
    if (name === "prepare_quote") return prepareQuote(args, locale, actor.id);
    if (name === "prepare_adjustment") return prepareAdjustment(args, locale, actor.id);
    if (name === "prepare_send") return prepareSend(text(args.submissionId), locale, actor.id);
    if (name === "cancel_pending") return cancelPending(text(args.confirmationId), locale);
    if (name === "navigate") return navigate(text(args.path), locale, actor);
    if (name === "focus_field") return focusField(text(args.target), locale, actor);
    if (name === "fill_field") return fillField(text(args.target), text(args.value), locale, actor);
    if (name === "click_button") return clickButton(text(args.target), locale, actor);
    if (name === "punch_in" || name === "punch_out") return punch(name, text(args.jobId), locale, actor);
    if (name === "log_work") return logWorkNote(args, locale, actor);
    if (name === "read_settings") {
      return { status: "ok", summary: await readSettingsSummary(actor.id) };
    }
    if (name === "update_settings") return updateSettings(args, locale, actor);
    if (toolNeedsConfirm(name, args)) return queueConfirm(name, args, locale, actor.id);
    if (name === "set_user_active") return changeUserActive(text(args.userId), args.active === true, locale);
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

async function searchJobs(query: string, status: string, locale: AssistantLocale, actor: AssistantActor): Promise<ToolResult> {
  const allowed = ["DRAFT", "SUBMITTED", "SENT", "WON", "LOST"] as const;
  const jobStatus = allowed.find((item) => item === status);
  const jobs = await prisma.job.findMany({
    where: {
      ...jobFilterFor(actor),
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

async function prepareQuote(args: Record<string, unknown>, locale: AssistantLocale, actorId: string): Promise<ToolResult> {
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

  const confirmationId = await remember("quote", args, actorId);
  const summary =
    locale === "en"
      ? `Quote prepared for ${who}, ${text(args.material)}, ${num(args.area)} ${text(args.areaUnit) === "m2" ? "square metres" : "square feet"}, pitch ${num(args.pitchRise)}/12. Not saved.`
      : `Soumission préparée pour ${who}, ${text(args.material)}, ${num(args.area)} ${text(args.areaUnit) === "m2" ? "m²" : "pi²"}, pente ${num(args.pitchRise)}/12. Pas encore enregistrée.`;

  return { status: "needs_confirmation", confirmationId, summary };
}

async function prepareAdjustment(args: Record<string, unknown>, locale: AssistantLocale, actorId: string): Promise<ToolResult> {
  const submissionId = text(args.submissionId);
  const submission = await prisma.submission.findUnique({ where: { id: submissionId } });

  if (!submission || submission.sentAt) {
    return { status: "error", summary: locale === "en" ? "That quote cannot be edited." : "Cette soumission ne peut pas être modifiée." };
  }

  const confirmationId = await remember("adjustment", args, actorId);

  return {
    status: "needs_confirmation",
    confirmationId,
    summary: locale === "en" ? "Price adjustment prepared. Not saved." : "Ajustement de prix préparé. Pas encore enregistré.",
  };
}

async function prepareSend(submissionId: string, locale: AssistantLocale, actorId: string): Promise<ToolResult> {
  const submission = await prisma.submission.findUnique({
    where: { id: submissionId },
    include: { job: { include: { client: true } } },
  });

  if (!submission) return { status: "error", summary: locale === "en" ? "No quote was found." : "Aucune soumission trouvée." };

  const confirmationId = await remember("send", { submissionId }, actorId);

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

const KIND_TOOL: Record<string, string> = {
  quote: "prepare_quote",
  adjustment: "prepare_adjustment",
  send: "prepare_send",
  create_user: "create_user",
  set_user_active: "set_user_active",
  export_payroll: "export_payroll",
};

export async function confirmPending(confirmationId: string, locale: AssistantLocale, actor: AssistantActor): Promise<ToolResult> {
  const pending = await prisma.aiPendingAction.findUnique({ where: { id: confirmationId } });

  if (!pending || pending.expiresAt.getTime() < Date.now()) {
    return { status: "error", summary: locale === "en" ? "That confirmation expired." : "Cette confirmation a expiré." };
  }

  const payload = record(JSON.parse(pending.payloadJson) as unknown);
  const toolName = KIND_TOOL[pending.kind] ?? pending.kind;

  if (text(payload.actorId) !== actor.id || !toolAllowed(actor.role, toolName)) {
    return denied(locale);
  }

  let summary: string;
  let ui: UiCommand | undefined;

  if (pending.kind === "quote") summary = await applyQuote(payload, locale);
  else if (pending.kind === "adjustment") summary = await applyAdjustment(payload, locale);
  else if (pending.kind === "send") summary = await applySend(text(payload.submissionId), locale);
  else if (pending.kind === "create_user") summary = await applyCreateUser(payload, locale);
  else if (pending.kind === "set_user_active") {
    const result = await changeUserActive(text(payload.userId), false, locale);
    await prisma.aiPendingAction.deleteMany({ where: { id: confirmationId } });
    return { ...result, confirmationId, status: result.status === "ok" ? "confirmed" : "error" };
  }
  else if (pending.kind === "export_payroll") {
    const week = text(payload.week);
    summary = locale === "en" ? "The payroll file is downloading." : "Le fichier de paie se télécharge.";
    ui = { type: "open", path: week ? `/api/paie?semaine=${encodeURIComponent(week)}` : "/api/paie" };
  } else summary = locale === "en" ? "Nothing to apply." : "Rien à appliquer.";

  await prisma.aiPendingAction.deleteMany({ where: { id: confirmationId } });

  return { status: "confirmed", confirmationId, summary, ui };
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

function navigate(path: string, locale: AssistantLocale, actor: AssistantActor): ToolResult {
  if (!navigationAllowed(actor.role, path)) return denied(locale);
  return {
    status: "ok",
    summary: locale === "en" ? `Opening ${path}.` : `J'ouvre ${path}.`,
    ui: { type: "navigate", path },
  };
}

function focusField(target: string, locale: AssistantLocale, actor: AssistantActor): ToolResult {
  if (!targetAllowed(actor.role, "focus", target)) return denied(locale);
  return { status: "ok", summary: locale === "en" ? `Showing ${target}.` : `Je montre ${target}.`, ui: { type: "focus", target } };
}

function fillField(target: string, value: string, locale: AssistantLocale, actor: AssistantActor): ToolResult {
  if (isSecretSettingKey(target)) {
    const focus = secretFocus(target);
    return {
      status: "error",
      summary: settingsUpdateSummary([], true, locale === "en" ? "en" : "fr"),
      ui: { type: "navigate", path: focus.path, target: focus.target },
    };
  }
  if (!targetAllowed(actor.role, "fill", target)) return denied(locale);
  const quiet = target.includes("password");
  return {
    status: "ok",
    summary: quiet
      ? locale === "en"
        ? "Password field filled."
        : "Champ du mot de passe rempli."
      : locale === "en"
        ? `Filled ${target}.`
        : `Champ ${target} rempli.`,
    ui: { type: "fill", target, value },
  };
}

function clickButton(target: string, locale: AssistantLocale, actor: AssistantActor): ToolResult {
  if (!targetAllowed(actor.role, "click", target)) return denied(locale);
  return { status: "ok", summary: locale === "en" ? `Pressed ${target}.` : `Bouton ${target} actionné.`, ui: { type: "click", target } };
}

async function punch(name: "punch_in" | "punch_out", jobId: string, locale: AssistantLocale, actor: AssistantActor): Promise<ToolResult> {
  if (!jobId || !(await canSeeJob(actor, jobId))) {
    return { status: "error", summary: locale === "en" ? "That job is not available." : "Ce chantier n'est pas accessible." };
  }

  const form = new FormData();
  form.set("jobId", jobId);
  const target = await runForm(name === "punch_in" ? punchIn : punchOut, form);

  if (target?.includes("erreur=")) {
    return { status: "error", summary: locale === "en" ? "The punch was not saved." : "Le pointage n'a pas été enregistré." };
  }

  return {
    status: "ok",
    summary: name === "punch_in" ? (locale === "en" ? "Punched in." : "Entrée enregistrée.") : locale === "en" ? "Punched out." : "Sortie enregistrée.",
    ui: { type: "navigate", path: `/chantiers/${jobId}` },
  };
}

async function logWorkNote(args: Record<string, unknown>, locale: AssistantLocale, actor: AssistantActor): Promise<ToolResult> {
  const jobId = text(args.jobId);

  if (!jobId || !(await canSeeJob(actor, jobId))) {
    return { status: "error", summary: locale === "en" ? "That job is not available." : "Ce chantier n'est pas accessible." };
  }

  const form = new FormData();
  form.set("jobId", jobId);
  form.set("body", text(args.body));
  form.set("lineCode", text(args.lineCode));
  form.set("customName", text(args.customName));
  form.set("quantity", text(args.quantity) || String(num(args.quantity) ?? ""));
  const target = await runForm(logWork, form);

  if (!text(args.body) || target?.includes("erreur=")) {
    return { status: "error", summary: locale === "en" ? "The work note was not saved." : "La note de travail n'a pas été enregistrée." };
  }

  return {
    status: "ok",
    summary: locale === "en" ? "Work note saved." : "Travail enregistré.",
    ui: { type: "navigate", path: `/chantiers/${jobId}` },
  };
}

async function queueConfirm(name: string, args: Record<string, unknown>, locale: AssistantLocale, actorId: string): Promise<ToolResult> {
  const confirmationId = await remember(name, args, actorId);
  const who = text(args.name) || text(args.username) || text(args.week);

  if (name === "create_user") {
    return {
      status: "needs_confirmation",
      confirmationId,
      summary: locale === "en" ? `Create the account ${who}. Not created yet.` : `Créer le compte ${who}. Pas encore créé.`,
    };
  }

  if (name === "set_user_active") {
    return {
      status: "needs_confirmation",
      confirmationId,
      summary: locale === "en" ? "Deactivate this account. Not done yet." : "Désactiver ce compte. Pas encore fait.",
    };
  }

  return {
    status: "needs_confirmation",
    confirmationId,
    summary: locale === "en" ? "Export the payroll file. Not done yet." : "Exporter le fichier de paie. Pas encore fait.",
  };
}

async function changeUserActive(userId: string, active: boolean, locale: AssistantLocale): Promise<ToolResult> {
  const member = await prisma.user.findUnique({ where: { id: userId } });

  if (!member) return { status: "error", summary: locale === "en" ? "Account not found." : "Compte introuvable." };

  const form = new FormData();
  form.set("id", member.id);
  form.set("name", member.name);
  form.set("username", member.username);
  form.set("role", member.role);
  form.set("hourly", centsToInput(member.hourlyCostCents));
  if (active) form.set("active", "on");
  const result = await updateMember(null, form);

  if (result && "error" in result) {
    return { status: "error", summary: locale === "en" ? "The account was not changed." : "Le compte n'a pas été modifié." };
  }

  return {
    status: "ok",
    summary: active
      ? locale === "en"
        ? `${member.name} is active.`
        : `${member.name} est actif.`
      : locale === "en"
        ? `${member.name} is deactivated.`
        : `${member.name} est désactivé.`,
  };
}

async function updateSettings(args: Record<string, unknown>, locale: AssistantLocale, actor: AssistantActor): Promise<ToolResult> {
  const raw = Array.isArray(args.fields) ? args.fields : [];
  const fields = raw.map(record).map((item) => ({ key: text(item.key), value: text(item.value) }));
  const split = splitSettingFields(fields);
  const localeCode = locale === "en" ? "en" : "fr";
  const applied = split.safe.length ? await applySettingsUpdate(split.safe, localeCode, actor.id) : { summary: settingsUpdateSummary([], false, localeCode) };
  if (!split.secretTargets.length) return { status: "ok", summary: applied.summary, ui: applied.ui };
  const focus = secretFocus(split.secretTargets[0] === "mail-password" ? "password" : "apiKey");
  return {
    status: "ok",
    summary: `${applied.summary} ${settingsUpdateSummary([], true, localeCode).replace(/^Aucun champ n'a changé\. |^No setting changed\. /, "")}`,
    ui: applied.ui ?? { type: "navigate", path: focus.path, target: focus.target },
  };
}

async function applyCreateUser(args: Record<string, unknown>, locale: AssistantLocale): Promise<string> {
  const form = new FormData();
  form.set("name", text(args.name));
  form.set("username", text(args.username));
  form.set("password", text(args.password));
  form.set("role", text(args.role));
  form.set("hourly", text(args.hourly) || "0");
  form.set("active", "on");
  const result = await createMember(null, form);

  if (result && "error" in result) {
    return locale === "en" ? "The account was not created." : "Le compte n'a pas été créé.";
  }

  return locale === "en" ? `Account ${text(args.name)} created.` : `Compte de ${text(args.name)} créé.`;
}
