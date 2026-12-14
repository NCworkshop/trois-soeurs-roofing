"use server";

import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { jobTypeLabel } from "@/lib/labels";
import type { MessageKey } from "@/lib/i18n";
import { prisma } from "@/lib/prisma";
import { validEmail } from "@/lib/postal";
import { getSettings } from "@/lib/settings";

export type QuoteFormState = { error: MessageKey } | { saved: true } | null;

function text(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

export async function generateQuote(formData: FormData): Promise<void> {
  await requireUser();
  const jobId = text(formData, "jobId");
  const job = await prisma.job.findUnique({ where: { id: jobId } });

  if (!job) notFound();

  const existing = await prisma.submission.findFirst({
    where: { jobId, sentAt: null },
    orderBy: { createdAt: "desc" },
  });

  if (existing) redirect(`/soumissions/${existing.id}`);

  const created = await prisma.submission.create({ data: { jobId } });
  redirect(`/soumissions/${created.id}`);
}

export async function sendQuote(_prev: QuoteFormState, formData: FormData): Promise<QuoteFormState> {
  await requireUser();
  const id = text(formData, "submissionId");
  const submission = await prisma.submission.findUnique({
    where: { id },
    include: { job: { include: { client: true, address: true } } },
  });

  if (!submission) notFound();

  const email = submission.job.client.email.trim();

  if (!validEmail(email)) {
    return { error: "quote.needEmail" };
  }

  const { job } = submission;
  console.log(
    [
      "Soumission à envoyer",
      `À : ${email}`,
      `Client : ${job.client.name}`,
      `Adresse : ${job.address.street}, ${job.address.city} ${job.address.postalCode}`,
      `Type : ${jobTypeLabel(job.type)}`,
      `Portée : ${job.description}`,
      "Montant : à déterminer",
    ].join("\n"),
  );

  const nextStatus = job.status === "DRAFT" || job.status === "SUBMITTED" ? "SENT" : job.status;

  await prisma.$transaction([
    prisma.submission.update({
      where: { id },
      data: { sentAt: new Date(), emailTo: email },
    }),
    prisma.job.update({
      where: { id: job.id },
      data: { status: nextStatus },
    }),
  ]);

  redirect(`/chantiers/${job.id}?envoye=1`);
}

export async function saveSettings(_prev: QuoteFormState, formData: FormData): Promise<QuoteFormState> {
  await requireUser();
  const name = text(formData, "name");

  if (!name) return { error: "settings.companyRequired" };

  await getSettings();
  await prisma.companySettings.update({
    where: { id: "default" },
    data: {
      name,
      rbqNumber: text(formData, "rbqNumber"),
      tpsNumber: text(formData, "tpsNumber"),
      tvqNumber: text(formData, "tvqNumber"),
    },
  });

  return { saved: true };
}
