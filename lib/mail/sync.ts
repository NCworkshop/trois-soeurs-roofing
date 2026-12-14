import "server-only";

import { randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { asMailFailure, MailFailure } from "./errors";
import { matchClientId, matchJobId, normalizeAddress } from "./match";
import { fetchGmail, fetchImap, fetchMicrosoft, gmailAddress, microsoftAddress, probeImap, sendGmail, sendMicrosoft, sendSmtp, type OutboundMail, type RemoteMessage } from "./remote";
import { gmailRaw } from "./rfc822";
import { markMailboxError, openMailbox, type MailSecrets } from "./store";

const SYNC_INTERVAL_MS = 15 * 60 * 1000;

async function pull(secrets: MailSecrets): Promise<RemoteMessage[]> {
  if (secrets.provider === "gmail") return fetchGmail(secrets.accessToken);
  if (secrets.provider === "microsoft") return fetchMicrosoft(secrets.accessToken);
  return fetchImap(secrets);
}

export async function syncMailbox(): Promise<number> {
  const secrets = await openMailbox();

  if (!secrets) return 0;

  try {
    const remote = await pull(secrets);
    const clients = await prisma.client.findMany({ select: { id: true, email: true } });
    const jobs = await prisma.job.findMany({ select: { id: true, clientId: true, updatedAt: true } });
    const book = jobs.map((job) => ({ id: job.id, clientId: job.clientId, updatedAt: job.updatedAt.getTime() }));
    const ours = normalizeAddress(secrets.email);

    for (const message of remote) {
      const clientId = matchClientId({ from: message.from, to: message.to }, clients);
      const fromAddress = normalizeAddress(message.from) || message.from.slice(0, 200);
      const toAddress = message.to.map((item) => normalizeAddress(item)).filter(Boolean).join(", ");

      await prisma.mailMessage.upsert({
        where: { accountId_externalId: { accountId: "default", externalId: message.externalId } },
        create: {
          accountId: "default",
          externalId: message.externalId,
          threadId: message.threadId,
          direction: fromAddress === ours ? "out" : "in",
          fromAddress,
          toAddress,
          subject: message.subject,
          snippet: message.snippet,
          sentAt: message.sentAt,
          clientId,
          jobId: matchJobId(clientId, book),
        },
        update: {
          threadId: message.threadId,
          subject: message.subject,
          snippet: message.snippet,
          clientId,
          jobId: matchJobId(clientId, book),
        },
      });
    }

    await prisma.mailAccount.update({
      where: { id: "default" },
      data: { lastSyncAt: new Date(), lastError: "", status: "connected" },
    });

    return remote.length;
  } catch (error) {
    const failure = asMailFailure(error);
    await markMailboxError(failure.code);
    throw failure;
  }
}

export async function syncMailboxIfStale(): Promise<void> {
  const row = await prisma.mailAccount.findUnique({ where: { id: "default" } });

  if (!row || row.status !== "connected") return;

  const hasSecret = row.provider === "imap" ? Boolean(row.passwordEnc) : Boolean(row.refreshTokenEnc || row.accessTokenEnc);

  if (!hasSecret) return;
  if (row.lastSyncAt && Date.now() - row.lastSyncAt.getTime() < SYNC_INTERVAL_MS) return;

  try {
    await syncMailbox();
  } catch {
    // The error code is stored on the account. The page still renders.
  }
}

export async function probeMailbox(): Promise<void> {
  const secrets = await openMailbox();

  if (!secrets) throw new MailFailure("config");

  try {
    if (secrets.provider === "gmail") await gmailAddress(secrets.accessToken);
    else if (secrets.provider === "microsoft") await microsoftAddress(secrets.accessToken);
    else await probeImap(secrets);

    await prisma.mailAccount.update({
      where: { id: "default" },
      data: { status: "connected", lastError: "" },
    });
  } catch (error) {
    const failure = asMailFailure(error);
    await markMailboxError(failure.code);
    throw failure;
  }
}

async function loadAttachment(url: string | null): Promise<OutboundMail["attachment"]> {
  if (!url || (!url.startsWith("https://") && !url.startsWith("http://"))) return null;

  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(8_000) });

    if (!response.ok) return null;

    const content = Buffer.from(await response.arrayBuffer());

    if (content.length === 0 || content.length > 8_000_000) return null;

    const type = (response.headers.get("content-type") ?? "application/pdf").split(";")[0]?.trim() || "application/pdf";

    return { filename: "soumission.pdf", content, contentType: type };
  } catch {
    return null;
  }
}

export async function sendMailboxMessage(input: {
  to: string;
  subject: string;
  text: string;
  pdfUrl?: string | null;
  clientId?: string | null;
  jobId?: string | null;
  submissionId?: string | null;
}): Promise<"account" | "stub"> {
  const secrets = await openMailbox();

  if (!secrets) return "stub";

  const attachment = await loadAttachment(input.pdfUrl ?? null);
  const mail: OutboundMail = {
    from: secrets.email,
    to: input.to,
    subject: input.subject,
    text: input.text,
    attachment,
  };

  try {
    if (secrets.provider === "gmail") await sendGmail(secrets.accessToken, gmailRaw(mail));
    else if (secrets.provider === "microsoft") await sendMicrosoft(secrets.accessToken, mail);
    else await sendSmtp(secrets, mail);
  } catch (error) {
    const failure = asMailFailure(error);
    await markMailboxError(failure.code);
    throw failure;
  }

  const id = randomBytes(12).toString("hex");

  await prisma.mailMessage.create({
    data: {
      accountId: "default",
      externalId: `local:${id}`,
      threadId: `local:${id}`,
      direction: "out",
      fromAddress: normalizeAddress(secrets.email),
      toAddress: normalizeAddress(input.to),
      subject: input.subject.slice(0, 300),
      snippet: input.text.replace(/\s+/g, " ").trim().slice(0, 500),
      sentAt: new Date(),
      clientId: input.clientId ?? null,
      jobId: input.jobId ?? null,
      submissionId: input.submissionId ?? null,
    },
  });

  return "account";
}

export async function rememberOAuthIdentity(provider: "gmail" | "microsoft", accessToken: string): Promise<string> {
  return provider === "gmail" ? gmailAddress(accessToken) : microsoftAddress(accessToken);
}
