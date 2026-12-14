"use server";

import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { formatMoney } from "@/lib/format";
import { getI18n } from "@/lib/i18n/server";
import type { MessageKey } from "@/lib/i18n";
import { jobTypeLabel } from "@/lib/labels";
import { prisma } from "@/lib/prisma";
import { validEmail } from "@/lib/postal";

export type QuoteFormState = { error: MessageKey } | { saved: true } | null;

function text(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

export async function sendQuote(_prev: QuoteFormState, formData: FormData): Promise<QuoteFormState> {
  await requireUser();
  const { t, locale } = await getI18n();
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
  const amount =
    submission.pretaxCents == null ? t("quote.pending") : formatMoney(submission.pretaxCents, locale);

  console.log(
    [
      "Soumission à envoyer",
      `À : ${email}`,
      `Client : ${job.client.name}`,
      `Adresse : ${job.address.street}, ${job.address.city} ${job.address.postalCode}`,
      `Type : ${jobTypeLabel(job.type, t)}`,
      `Portée : ${job.description}`,
      `Montant hors taxes : ${amount}`,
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
