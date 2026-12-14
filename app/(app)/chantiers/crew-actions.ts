"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/access";
import { requireUser } from "@/lib/auth";
import { canSeeJob } from "@/lib/access";
import { lineCopy } from "@/lib/estimate/lines";
import { readLines } from "@/lib/estimate/storage";
import { unitCostFor } from "@/lib/crew/plan";
import { dollarsToCents, parseTorontoLocal } from "@/lib/crew/time";
import { getI18n } from "@/lib/i18n/server";
import { prisma } from "@/lib/prisma";
import { saveUploadedPhoto } from "@/lib/photos";

function jobPath(jobId: string, query: string): string {
  return `/chantiers/${jobId}?${query}`;
}

async function readableJob(jobId: string) {
  const user = await requireUser();
  const allowed = await canSeeJob(user, jobId);

  if (!allowed) redirect("/chantiers");

  return user;
}

export async function punchIn(formData: FormData): Promise<void> {
  const jobId = String(formData.get("jobId") ?? "");
  const user = await readableJob(jobId);
  const open = await prisma.timePunch.findFirst({ where: { userId: user.id, endedAt: null } });

  if (open) redirect(jobPath(jobId, "erreur=deja"));

  await prisma.timePunch.create({
    data: { userId: user.id, jobId, startedAt: new Date() },
  });
  revalidatePath(`/chantiers/${jobId}`);
  revalidatePath("/dashboard");
  redirect(jobPath(jobId, "avis=entree"));
}

export async function punchOut(formData: FormData): Promise<void> {
  const jobId = String(formData.get("jobId") ?? "");
  const user = await readableJob(jobId);
  const open = await prisma.timePunch.findFirst({ where: { userId: user.id, jobId, endedAt: null } });

  if (!open) redirect(jobPath(jobId, "erreur=pasentree"));

  await prisma.timePunch.update({
    where: { id: open.id },
    data: { endedAt: new Date() },
  });
  revalidatePath(`/chantiers/${jobId}`);
  revalidatePath("/dashboard");
  redirect(jobPath(jobId, "avis=sortie"));
}

export async function logWork(formData: FormData): Promise<void> {
  const jobId = String(formData.get("jobId") ?? "");
  const user = await readableJob(jobId);
  const body = String(formData.get("body") ?? "").trim();

  if (!body || body.length > 4000) redirect(jobPath(jobId, "erreur=travail"));

  const lineCode = String(formData.get("lineCode") ?? "");
  const customName = String(formData.get("customName") ?? "").trim();
  const quantityRaw = String(formData.get("quantity") ?? "").trim().replace(",", ".");
  const wantsMaterial = lineCode !== "";
  let quantity = 0;

  if (wantsMaterial) {
    if (!/^\d+(\.\d{1,3})?$/.test(quantityRaw)) redirect(jobPath(jobId, "erreur=materiau"));
    quantity = Number(quantityRaw);
    if (quantity <= 0 || quantity > 100_000) redirect(jobPath(jobId, "erreur=materiau"));
    if (lineCode === "other" && !customName) redirect(jobPath(jobId, "erreur=materiau"));
    if (lineCode !== "other" && !(lineCode in lineCopy)) redirect(jobPath(jobId, "erreur=materiau"));
  }

  const file = formData.get("photo");
  let photoUrl = "";

  if (file instanceof File && file.size > 0) {
    try {
      photoUrl = await saveUploadedPhoto(Buffer.from(await file.arrayBuffer()));
    } catch {
      redirect(jobPath(jobId, "erreur=photo"));
    }
  }

  const { t } = await getI18n();
  const log = await prisma.workLog.create({
    data: { userId: user.id, jobId, body },
  });

  if (photoUrl) {
    await prisma.jobPhoto.create({
      data: { jobId, workLogId: log.id, url: photoUrl },
    });
  }

  if (wantsMaterial) {
    const submissions = await prisma.submission.findMany({
      where: { jobId },
      orderBy: { createdAt: "desc" },
      select: { linesJson: true },
    });
    const latest = submissions.find((item) => readLines(item.linesJson).length > 0);
    const lines = readLines(latest?.linesJson);
    const known = lineCode !== "other" && lineCode in lineCopy ? lineCopy[lineCode as keyof typeof lineCopy] : null;

    await prisma.usedMaterial.create({
      data: {
        jobId,
        workLogId: log.id,
        userId: user.id,
        lineCode: known ? lineCode : "",
        name: known ? t(known.label) : customName,
        unit: known ? t(known.unit) : "",
        quantity,
        unitCostCents: known ? unitCostFor(lines, lineCode) : 0,
      },
    });
  }

  revalidatePath(`/chantiers/${jobId}`);
  redirect(jobPath(jobId, "avis=travail"));
}

export async function assignCrew(formData: FormData): Promise<void> {
  await requireAdmin();
  const jobId = String(formData.get("jobId") ?? "");
  const job = await prisma.job.findUnique({ where: { id: jobId }, select: { id: true } });

  if (!job) redirect("/chantiers");

  const requested = formData.getAll("userId").map((value) => String(value));
  const crew = await prisma.user.findMany({
    where: { id: { in: requested }, active: true },
    select: { id: true },
  });

  await prisma.$transaction([
    prisma.jobAssignment.deleteMany({ where: { jobId } }),
    prisma.jobAssignment.createMany({ data: crew.map((member) => ({ jobId, userId: member.id })) }),
  ]);
  revalidatePath(`/chantiers/${jobId}`);
  redirect(jobPath(jobId, "avis=equipe"));
}

export async function setContract(formData: FormData): Promise<void> {
  await requireAdmin();
  const jobId = String(formData.get("jobId") ?? "");
  const raw = String(formData.get("amount") ?? "");
  const job = await prisma.job.findUnique({ where: { id: jobId }, select: { id: true } });

  if (!job) redirect("/chantiers");

  const cents = raw.trim() === "" ? null : dollarsToCents(raw);

  if (raw.trim() !== "" && cents == null) redirect(jobPath(jobId, "erreur=contrat"));

  await prisma.job.update({ where: { id: jobId }, data: { contractCents: cents } });
  revalidatePath(`/chantiers/${jobId}`);
  revalidatePath("/dashboard");
  redirect(jobPath(jobId, "avis=contrat"));
}

export async function correctPunch(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const punchId = String(formData.get("punchId") ?? "");
  const punch = await prisma.timePunch.findUnique({ where: { id: punchId } });

  if (!punch) redirect("/chantiers");

  const startedAt = parseTorontoLocal(String(formData.get("startedAt") ?? ""));
  const endedRaw = String(formData.get("endedAt") ?? "").trim();
  const endedAt = endedRaw ? parseTorontoLocal(endedRaw) : null;

  if (!startedAt || (endedRaw && !endedAt) || (endedAt && endedAt.getTime() <= startedAt.getTime())) {
    redirect(jobPath(punch.jobId, "erreur=pointage"));
  }

  const before = { startedAt: punch.startedAt.toISOString(), endedAt: punch.endedAt?.toISOString() ?? null };
  const after = { startedAt: startedAt.toISOString(), endedAt: endedAt?.toISOString() ?? null };

  if (before.startedAt !== after.startedAt || before.endedAt !== after.endedAt) {
    await prisma.$transaction([
      prisma.timePunch.update({ where: { id: punch.id }, data: { startedAt, endedAt } }),
      prisma.timePunchAudit.create({
        data: {
          punchId: punch.id,
          actorId: admin.id,
          beforeJson: JSON.stringify(before),
          afterJson: JSON.stringify(after),
        },
      }),
    ]);
  }

  revalidatePath(`/chantiers/${punch.jobId}`);
  revalidatePath("/dashboard");
  redirect(jobPath(punch.jobId, "avis=pointage"));
}

export async function setMaterialCost(formData: FormData): Promise<void> {
  await requireAdmin();
  const materialId = String(formData.get("materialId") ?? "");
  const material = await prisma.usedMaterial.findUnique({ where: { id: materialId } });

  if (!material) redirect("/chantiers");

  const cents = dollarsToCents(String(formData.get("unitCost") ?? ""));

  if (cents == null) redirect(jobPath(material.jobId, "erreur=cout"));

  await prisma.usedMaterial.update({ where: { id: material.id }, data: { unitCostCents: cents } });
  revalidatePath(`/chantiers/${material.jobId}`);
  revalidatePath("/dashboard");
  redirect(jobPath(material.jobId, "avis=cout"));
}
