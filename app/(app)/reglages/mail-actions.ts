"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/access";
import type { MessageKey } from "@/lib/i18n";
import { encryptionReady } from "@/lib/mail/env";
import { MailFailure } from "@/lib/mail/errors";
import { probeImap } from "@/lib/mail/remote";
import { probeMailbox, sendMailboxMessage, syncMailbox } from "@/lib/mail/sync";
import { disconnectMailbox, openMailbox, saveImapAccount } from "@/lib/mail/store";
import { validEmail } from "@/lib/postal";
import { prisma } from "@/lib/prisma";

export type MailFormState = { error: MessageKey } | { saved: MessageKey } | null;

function text(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

function port(value: string, fallback: number): number | null {
  if (!value) return fallback;

  const parsed = Number(value);

  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 65535) return null;

  return parsed;
}

function host(value: string): boolean {
  return /^[a-z0-9.-]+$/i.test(value) && value.includes(".") && !value.includes("..");
}

export async function saveImapMailbox(_prev: MailFormState, formData: FormData): Promise<MailFormState> {
  await requireAdmin();

  if (!encryptionReady()) return { error: "mail.needKey" };

  const email = text(formData, "email").toLowerCase();
  const username = text(formData, "username") || email;
  let password = text(formData, "password");

  if (!password) {
    const existing = await openMailbox();
    if (existing?.provider === "imap" && existing.password) password = existing.password;
  }
  const imapHost = text(formData, "imapHost").toLowerCase();
  const smtpHost = text(formData, "smtpHost").toLowerCase();
  const imapPort = port(text(formData, "imapPort"), 993);
  const smtpPort = port(text(formData, "smtpPort"), 587);

  if (!validEmail(email) || !password || password.length > 200 || !host(imapHost) || !host(smtpHost) || imapPort == null || smtpPort == null) {
    return { error: "mail.invalid" };
  }

  try {
    await probeImap({
      provider: "imap",
      email,
      username,
      password,
      accessToken: "",
      refreshToken: "",
      imapHost,
      imapPort,
      smtpHost,
      smtpPort,
    });
    await saveImapAccount({ email, username, password, imapHost, imapPort, smtpHost, smtpPort });
  } catch (error) {
    if (error instanceof MailFailure && error.code === "key") return { error: "mail.needKey" };
    if (error instanceof MailFailure && error.code === "network") return { error: "mail.networkError" };
    return { error: "mail.authError" };
  }

  revalidatePath("/reglages");
  return { saved: "mail.connected" };
}

export async function disconnectMailboxAction(): Promise<void> {
  await requireAdmin();
  await disconnectMailbox();
  revalidatePath("/reglages");
}

export async function testMailboxAction(): Promise<MailFormState> {
  await requireAdmin();

  try {
    await probeMailbox();
  } catch (error) {
    if (error instanceof MailFailure && error.code === "key") return { error: "mail.needKey" };
    if (error instanceof MailFailure && error.code === "config") return { error: "mail.configError" };
    if (error instanceof MailFailure && error.code === "network") return { error: "mail.networkError" };
    return { error: "mail.authError" };
  }

  revalidatePath("/reglages");
  return { saved: "mail.testOk" };
}

export async function syncMailboxAction(): Promise<MailFormState> {
  await requireAdmin();

  try {
    await syncMailbox();
  } catch (error) {
    if (error instanceof MailFailure && error.code === "key") return { error: "mail.needKey" };
    if (error instanceof MailFailure && error.code === "config") return { error: "mail.configError" };
    if (error instanceof MailFailure && error.code === "auth") return { error: "mail.authError" };
    return { error: "mail.networkError" };
  }

  revalidatePath("/reglages");
  revalidatePath("/chantiers");
  revalidatePath("/clients");
  return { saved: "mail.synced" };
}

export async function sendClientMessage(_prev: MailFormState, formData: FormData): Promise<MailFormState> {
  await requireAdmin();
  const clientId = text(formData, "clientId");
  const jobId = text(formData, "jobId");
  const subject = text(formData, "subject");
  const body = text(formData, "body");
  const client = await prisma.client.findUnique({ where: { id: clientId } });

  if (!client || !validEmail(client.email)) return { error: "quote.needEmail" };
  if (!subject || subject.length > 200 || !body || body.length > 5000) return { error: "mail.invalid" };

  const job = jobId ? await prisma.job.findFirst({ where: { id: jobId, clientId } }) : null;
  let result: "account" | "stub";

  try {
    result = await sendMailboxMessage({
      to: client.email.trim(),
      subject,
      text: body,
      clientId,
      jobId: job?.id ?? null,
    });
  } catch {
    return { error: "mail.sendFailed" };
  }

  if (result === "stub") return { error: "mail.sentStub" };

  if (job) revalidatePath(`/chantiers/${job.id}`);
  revalidatePath(`/clients/${clientId}`);

  return { saved: "mail.sent" };
}
