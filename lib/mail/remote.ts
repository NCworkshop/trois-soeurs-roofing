import "server-only";

import { ImapFlow } from "imapflow";
import nodemailer from "nodemailer";
import { MailFailure } from "./errors";
import type { MailSecrets } from "./store";

export type RemoteMessage = {
  externalId: string;
  threadId: string;
  from: string;
  to: string[];
  subject: string;
  snippet: string;
  sentAt: Date;
};

export type OutboundMail = {
  from: string;
  to: string;
  subject: string;
  text: string;
  attachment: { filename: string; content: Buffer; contentType: string } | null;
};

function clip(value: string, max: number): string {
  const trimmed = value.replace(/\s+/g, " ").trim();
  return trimmed.length > max ? trimmed.slice(0, max) : trimmed;
}

function dateOrNow(value: unknown): Date {
  if (typeof value !== "string" && !(value instanceof Date)) return new Date();

  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? new Date() : date;
}

async function gmailJson(accessToken: string, path: string): Promise<unknown> {
  const response = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/${path}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(12_000),
  });

  if (response.status === 401 || response.status === 403) throw new MailFailure("auth");
  if (!response.ok) throw new MailFailure("network");

  return response.json();
}

export async function gmailAddress(accessToken: string): Promise<string> {
  const body = (await gmailJson(accessToken, "profile")) as { emailAddress?: string };

  if (!body.emailAddress) throw new MailFailure("auth");

  return body.emailAddress;
}

export async function fetchGmail(accessToken: string): Promise<RemoteMessage[]> {
  const listed = (await gmailJson(accessToken, "messages?maxResults=20&q=newer_than:30d")) as {
    messages?: Array<{ id?: string; threadId?: string }>;
  };
  const ids = (listed.messages ?? []).map((item) => item.id).filter((id): id is string => Boolean(id));
  const messages: RemoteMessage[] = [];

  for (const id of ids) {
    const body = (await gmailJson(
      accessToken,
      `messages/${encodeURIComponent(id)}?format=metadata&metadataHeaders=From&metadataHeaders=To&metadataHeaders=Subject&metadataHeaders=Date`,
    )) as {
      id?: string;
      threadId?: string;
      snippet?: string;
      internalDate?: string;
      payload?: { headers?: Array<{ name?: string; value?: string }> };
    };
    const headers = body.payload?.headers ?? [];
    const header = (name: string) => headers.find((item) => item.name?.toLowerCase() === name)?.value ?? "";
    const internal = Number(body.internalDate);

    messages.push({
      externalId: body.id || id,
      threadId: body.threadId || body.id || id,
      from: header("from"),
      to: header("to")
        .split(",")
        .map((part) => part.trim())
        .filter(Boolean),
      subject: clip(header("subject"), 300),
      snippet: clip(body.snippet ?? "", 500),
      sentAt: Number.isFinite(internal) && internal > 0 ? new Date(internal) : dateOrNow(header("date")),
    });
  }

  return messages;
}

export async function sendGmail(accessToken: string, raw: string): Promise<void> {
  const response = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ raw }),
    signal: AbortSignal.timeout(15_000),
  });

  if (response.status === 401 || response.status === 403) throw new MailFailure("auth");
  if (!response.ok) throw new MailFailure("network");
}

type GraphMessage = {
  id?: string;
  conversationId?: string;
  subject?: string;
  bodyPreview?: string;
  receivedDateTime?: string;
  sentDateTime?: string;
  isDraft?: boolean;
  from?: { emailAddress?: { address?: string } };
  toRecipients?: Array<{ emailAddress?: { address?: string } }>;
};

async function graphJson(accessToken: string, path: string): Promise<unknown> {
  const response = await fetch(`https://graph.microsoft.com/v1.0${path}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(12_000),
  });

  if (response.status === 401 || response.status === 403) throw new MailFailure("auth");
  if (!response.ok) throw new MailFailure("network");

  return response.json();
}

export async function microsoftAddress(accessToken: string): Promise<string> {
  const body = (await graphJson(accessToken, "/me?$select=mail,userPrincipalName")) as {
    mail?: string;
    userPrincipalName?: string;
  };
  const email = body.mail || body.userPrincipalName;

  if (!email) throw new MailFailure("auth");

  return email;
}

function graphMessage(item: GraphMessage): RemoteMessage | null {
  if (!item.id || item.isDraft) return null;

  return {
    externalId: item.id,
    threadId: item.conversationId || item.id,
    from: item.from?.emailAddress?.address ?? "",
    to: (item.toRecipients ?? []).map((recipient) => recipient.emailAddress?.address ?? "").filter(Boolean),
    subject: clip(item.subject ?? "", 300),
    snippet: clip(item.bodyPreview ?? "", 500),
    sentAt: dateOrNow(item.receivedDateTime || item.sentDateTime),
  };
}

export async function fetchMicrosoft(accessToken: string): Promise<RemoteMessage[]> {
  const select = "$select=id,conversationId,subject,bodyPreview,from,toRecipients,receivedDateTime,sentDateTime,isDraft&$top=15";
  const inbox = (await graphJson(accessToken, `/me/mailFolders/inbox/messages?${select}`)) as { value?: GraphMessage[] };
  const sent = (await graphJson(accessToken, `/me/mailFolders/sentitems/messages?${select}`)) as { value?: GraphMessage[] };

  return [...(inbox.value ?? []), ...(sent.value ?? [])].flatMap((item) => {
    const message = graphMessage(item);
    return message ? [message] : [];
  });
}

export async function sendMicrosoft(accessToken: string, mail: OutboundMail): Promise<void> {
  const attachments = mail.attachment
    ? [
        {
          "@odata.type": "#microsoft.graph.fileAttachment",
          name: mail.attachment.filename,
          contentType: mail.attachment.contentType,
          contentBytes: mail.attachment.content.toString("base64"),
        },
      ]
    : [];
  const response = await fetch("https://graph.microsoft.com/v1.0/me/sendMail", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      saveToSentItems: true,
      message: {
        subject: mail.subject,
        body: { contentType: "Text", content: mail.text },
        toRecipients: [{ emailAddress: { address: mail.to } }],
        attachments,
      },
    }),
    signal: AbortSignal.timeout(15_000),
  });

  if (response.status === 401 || response.status === 403) throw new MailFailure("auth");
  if (!response.ok) throw new MailFailure("network");
}

function imapClient(secrets: MailSecrets): ImapFlow {
  return new ImapFlow({
    host: secrets.imapHost,
    port: secrets.imapPort,
    secure: secrets.imapPort !== 143,
    auth: { user: secrets.username || secrets.email, pass: secrets.password },
    logger: false,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
  });
}

export async function probeImap(secrets: MailSecrets): Promise<void> {
  const client = imapClient(secrets);

  try {
    await client.connect();
    await client.logout();
  } catch (error) {
    if (error instanceof MailFailure) throw error;
    throw new MailFailure("auth");
  }

  const transport = nodemailer.createTransport({
    host: secrets.smtpHost,
    port: secrets.smtpPort,
    secure: secrets.smtpPort === 465,
    auth: { user: secrets.username || secrets.email, pass: secrets.password },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
  });

  try {
    await transport.verify();
  } catch {
    throw new MailFailure("auth");
  }
}

export async function fetchImap(secrets: MailSecrets): Promise<RemoteMessage[]> {
  const client = imapClient(secrets);

  try {
    await client.connect();
    const lock = await client.getMailboxLock("INBOX");

    try {
      const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      const uids = await client.search({ since });
      const recent = (uids || []).slice(-20);

      if (recent.length === 0) return [];

      const messages: RemoteMessage[] = [];

      for await (const message of client.fetch(recent, { envelope: true, uid: true }, { uid: true })) {
        const envelope = message.envelope;
        const from = envelope?.from?.[0]?.address ?? "";
        const to = (envelope?.to ?? []).map((item) => item.address ?? "").filter(Boolean);

        messages.push({
          externalId: `imap:${message.uid}`,
          threadId: envelope?.messageId || `imap:${message.uid}`,
          from,
          to,
          subject: clip(envelope?.subject ?? "", 300),
          snippet: clip(envelope?.subject ?? "", 180),
          sentAt: envelope?.date instanceof Date ? envelope.date : new Date(),
        });
      }

      return messages;
    } finally {
      lock.release();
    }
  } catch (error) {
    if (error instanceof MailFailure) throw error;
    throw new MailFailure("auth");
  } finally {
    await client.logout().catch(() => undefined);
  }
}

export async function sendSmtp(secrets: MailSecrets, mail: OutboundMail): Promise<void> {
  const transport = nodemailer.createTransport({
    host: secrets.smtpHost,
    port: secrets.smtpPort,
    secure: secrets.smtpPort === 465,
    auth: { user: secrets.username || secrets.email, pass: secrets.password },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
  });

  try {
    await transport.sendMail({
      from: secrets.email,
      to: mail.to,
      subject: mail.subject,
      text: mail.text,
      attachments: mail.attachment
        ? [{ filename: mail.attachment.filename, content: mail.attachment.content, contentType: mail.attachment.contentType }]
        : undefined,
    });
  } catch {
    throw new MailFailure("network");
  }
}
