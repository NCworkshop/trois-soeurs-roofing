"use server";

import { notFound, redirect } from "next/navigation";
import { requireAdmin } from "@/lib/access";
import { formatMoney } from "@/lib/format";
import { getI18n } from "@/lib/i18n/server";
import type { MessageKey } from "@/lib/i18n";
import { jobTypeLabel } from "@/lib/labels";
import { MailFailure } from "@/lib/mail/errors";
import { sendMailboxMessage } from "@/lib/mail/sync";
import { prisma } from "@/lib/prisma";
import { validEmail } from "@/lib/postal";

export type QuoteFormState = { error: MessageKey } | { saved: true } | null;

function text(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

export async function sendQuote(_prev: QuoteFormState, formData: FormData): Promise<QuoteFormState> {
  await requireAdmin();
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
  const subject = `${t("quote.title")} — ${job.client.name}`;
  const body = [
    t("quote.title"),
    `${t("jobs.chooseClient")}: ${job.client.name}`,
    `${t("quote.worksite")}: ${job.address.street}, ${job.address.city} ${job.address.postalCode}`,
    `${t("jobs.type")}: ${jobTypeLabel(job.type, t)}`,
    `${t("quote.scope")}: ${job.description}`,
    `${t("quote.pretax")}: ${amount}`,
  ].join("\n");
  let via: "account" | "stub";

  try {
    via = await sendMailboxMessage({
      to: email,
      subject,
      text: body,
      pdfUrl: submission.pdfUrl,
      clientId: job.clientId,
      jobId: job.id,
      submissionId: submission.id,
    });
  } catch (error) {
    if (error instanceof MailFailure) return { error: "mail.sendFailed" };
    return { error: "mail.sendFailed" };
  }

  if (via === "stub") {
    console.log(
      [
        "Soumission à envoyer (aucune boîte connectée)",
        `À : ${email}`,
        `Client : ${job.client.name}`,
        `Adresse : ${job.address.street}, ${job.address.city} ${job.address.postalCode}`,
        `Type : ${jobTypeLabel(job.type, t)}`,
        `Portée : ${job.description}`,
        `Montant hors taxes : ${amount}`,
      ].join("\n"),
    );
  }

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

  redirect(`/chantiers/${job.id}?envoye=1${via === "stub" ? "&courriel=manuel" : ""}`);
}
