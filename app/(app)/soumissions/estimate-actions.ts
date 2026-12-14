"use server";

import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { requireAdmin } from "@/lib/access";
import {
  calculateEstimate,
  MATERIALS,
  priceLines,
  type EstimateInput,
  type EstimateLine,
  type Material,
} from "@/lib/estimate/calculate";
import { SQFT_PER_M2 } from "@/lib/estimate/geometry";
import { lineCopy } from "@/lib/estimate/lines";
import { parseDecimal } from "@/lib/estimate/number";
import {
  emptyMeasurement,
  measurementFromSolar,
  readMeasurement,
  type StoredAnswers,
  type StoredMeasurement,
} from "@/lib/estimate/storage";
import type { MessageKey } from "@/lib/i18n";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";
import { measureRoof } from "@/lib/solar/measure";

export type EstimateFormState = { error: MessageKey } | null;
export type LinesFormState = { error: MessageKey } | { saved: true } | null;

function text(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

function addressLine(address: { street: string; city: string; postalCode: string }): string {
  return `${address.street}, ${address.city}, ${address.postalCode}, Canada`;
}

async function measureJob(address: {
  id: string;
  street: string;
  city: string;
  postalCode: string;
  latitude: number | null;
  longitude: number | null;
}) {
  const result = await measureRoof({
    address: addressLine(address),
    latitude: address.latitude,
    longitude: address.longitude,
    apiKey: process.env.GOOGLE_MAPS_API_KEY ?? null,
  });

  if (result.latitude != null && result.longitude != null && (address.latitude == null || address.longitude == null)) {
    await prisma.address.update({
      where: { id: address.id },
      data: { latitude: result.latitude, longitude: result.longitude },
    });
  }

  if (result.building && result.latitude != null && result.longitude != null) {
    return measurementFromSolar(result.building, result.latitude, result.longitude);
  }

  return emptyMeasurement(result.failure, result.latitude, result.longitude);
}

export async function startAutomaticQuote(formData: FormData): Promise<void> {
  await requireAdmin();
  const jobId = text(formData, "jobId");
  const job = await prisma.job.findUnique({
    where: { id: jobId },
    include: { address: true },
  });

  if (!job) notFound();

  const existing = await prisma.submission.findFirst({
    where: { jobId, sentAt: null },
    orderBy: { createdAt: "desc" },
  });

  if (existing?.mode === "automatic") {
    redirect(`/soumissions/${existing.id}`);
  }

  const measurement = await measureJob(job.address);

  if (existing) {
    await prisma.submission.update({
      where: { id: existing.id },
      data: { mode: "automatic", measurementJson: JSON.stringify(measurement) },
    });
    redirect(`/soumissions/${existing.id}`);
  }

  const created = await prisma.submission.create({
    data: {
      jobId,
      mode: "automatic",
      measurementJson: JSON.stringify(measurement),
    },
  });

  redirect(`/soumissions/${created.id}`);
}

export async function retryMeasurement(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = text(formData, "submissionId");
  const submission = await prisma.submission.findUnique({
    where: { id },
    include: { job: { include: { address: true } } },
  });

  if (!submission || submission.sentAt) notFound();

  const measurement = await measureJob(submission.job.address);

  await prisma.submission.update({
    where: { id },
    data: { mode: "automatic", measurementJson: JSON.stringify(measurement) },
  });

  redirect(`/soumissions/${id}?modifier=1`);
}

function readRing(raw: string): Array<[number, number]> | null {
  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw) as unknown;

    if (!Array.isArray(parsed) || parsed.length < 3) return null;

    const points: Array<[number, number]> = [];

    for (const point of parsed) {
      if (!Array.isArray(point) || point.length < 2) return null;
      if (typeof point[0] !== "number" || typeof point[1] !== "number") return null;
      points.push([point[0], point[1]]);
    }

    return points;
  } catch {
    return null;
  }
}

export async function calculateQuote(_prev: EstimateFormState, formData: FormData): Promise<EstimateFormState> {
  await requireAdmin();
  const id = text(formData, "submissionId");
  const submission = await prisma.submission.findUnique({ where: { id } });

  if (!submission || submission.sentAt) notFound();

  const saved = readMeasurement(submission.measurementJson);
  const areaInput = parseDecimal(text(formData, "areaInput"));
  const areaUnit = text(formData, "areaUnit") === "m2" ? "m2" : "sqft";
  const pitchRise = parseDecimal(text(formData, "pitchRise"));
  const facesRaw = parseDecimal(text(formData, "faces"));
  const sourceRaw = text(formData, "source");
  const source = sourceRaw === "solar" || sourceRaw === "trace" || sourceRaw === "manual" ? sourceRaw : saved.source;
  const material = MATERIALS.find((item) => item === text(formData, "material")) ?? null;
  const tearOffLayers = parseDecimal(text(formData, "tearOffLayers"));
  const storeys = parseDecimal(text(formData, "storeys"));
  const chimneys = parseDecimal(text(formData, "chimneys"));
  const skylights = parseDecimal(text(formData, "skylights"));
  const vents = parseDecimal(text(formData, "vents"));
  const counts = [chimneys, skylights, vents];

  if (
    areaInput == null ||
    !(areaInput > 0) ||
    pitchRise == null ||
    pitchRise < 0 ||
    pitchRise > 24 ||
    facesRaw == null ||
    facesRaw < 1 ||
    facesRaw > 40 ||
    !material ||
    tearOffLayers == null ||
    tearOffLayers < 0 ||
    tearOffLayers > 6 ||
    (storeys !== 1 && storeys !== 2 && storeys !== 3) ||
    counts.some((count) => count == null || !Number.isInteger(count) || count < 0 || count > 50)
  ) {
    return { error: "measure.invalid" };
  }

  const faces = Math.round(facesRaw);
  const planFromInput = areaUnit === "m2" ? areaInput * SQFT_PER_M2 : areaInput;
  const areaMatches =
    saved.planAreaSqFt > 0 && Math.abs(planFromInput - saved.planAreaSqFt) <= Math.max(5, saved.planAreaSqFt * 0.02);
  const useSolar = source === "solar" && areaMatches && saved.solarSurfaceSqFt > 0;
  const measurement: StoredMeasurement = {
    ...saved,
    source,
    areaInput,
    areaUnit,
    planAreaSqFt: planFromInput,
    pitchRise,
    faces,
    ring: readRing(text(formData, "ring")),
  };
  const answers: StoredAnswers = {
    version: 1,
    material,
    tearOffLayers: Math.round(tearOffLayers),
    storeys,
    pitchRise,
    chimneys: Math.round(chimneys ?? 0),
    skylights: Math.round(skylights ?? 0),
    vents: Math.round(vents ?? 0),
    dripEdge: text(formData, "dripEdge") === "1",
    ventilation: text(formData, "ventilation") === "1",
    container: text(formData, "container") === "1",
    permit: text(formData, "permit") === "1",
  };
  const estimateInput: EstimateInput = {
    source,
    planAreaSqFt: planFromInput,
    solarSurfaceSqFt: useSolar ? saved.solarSurfaceSqFt : 0,
    suggestedPitchRise: saved.suggestedPitchRise,
    pitchRise,
    faces,
    material: material satisfies Material,
    tearOffLayers: answers.tearOffLayers,
    storeys: answers.storeys,
    chimneys: answers.chimneys,
    skylights: answers.skylights,
    vents: answers.vents,
    dripEdge: answers.dripEdge,
    ventilation: answers.ventilation,
    container: answers.container,
    permit: answers.permit,
  };

  let result;

  try {
    result = calculateEstimate(estimateInput, (await getSettings()).pricing);
  } catch {
    return { error: "measure.invalid" };
  }

  await prisma.submission.update({
    where: { id },
    data: {
      mode: "automatic",
      measurementJson: JSON.stringify(measurement),
      answersJson: JSON.stringify(answers),
      summaryJson: JSON.stringify(result.summary),
      linesJson: JSON.stringify(result.lines),
      marginPercent: result.marginPercent,
      pretaxCents: result.pretaxCents,
    },
  });

  redirect(`/soumissions/${id}`);
}

export async function saveQuoteLines(_prev: LinesFormState, formData: FormData): Promise<LinesFormState> {
  await requireAdmin();
  const id = text(formData, "submissionId");
  const submission = await prisma.submission.findUnique({ where: { id } });

  if (!submission) notFound();
  if (submission.sentAt) return { error: "quote.sentLocked" };

  const codes = formData.getAll("lineCode").map(String);
  const quantities = formData.getAll("quantity").map(String);
  const prices = formData.getAll("unitPrice").map(String);

  if (codes.length === 0 || codes.length !== quantities.length || codes.length !== prices.length) {
    return { error: "quote.linesInvalid" };
  }

  const lines: EstimateLine[] = [];

  for (let index = 0; index < codes.length; index += 1) {
    const code = codes[index] ?? "";

    if (!(code in lineCopy)) return { error: "quote.linesInvalid" };

    const quantity = parseDecimal(quantities[index] ?? "");
    const dollars = parseDecimal(prices[index] ?? "");

    if (quantity == null || quantity < 0 || quantity > 100_000 || dollars == null || dollars < 0 || dollars > 1_000_000) {
      return { error: "quote.linesInvalid" };
    }

    lines.push({
      code,
      quantity,
      unitPriceCents: Math.round(dollars * 100),
      amountCents: 0,
    });
  }

  const margin = parseDecimal(text(formData, "marginPercent"));

  if (margin == null || margin < 0 || margin > 100) return { error: "quote.linesInvalid" };

  const priced = priceLines(lines, margin);

  await prisma.submission.update({
    where: { id },
    data: {
      linesJson: JSON.stringify(priced.lines),
      marginPercent: priced.marginPercent,
      pretaxCents: priced.pretaxCents,
    },
  });
  revalidatePath(`/soumissions/${id}`);

  return { saved: true };
}
