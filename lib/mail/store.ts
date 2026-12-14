import "server-only";

import { prisma } from "@/lib/prisma";
import { decryptSecret, encryptSecret } from "./crypto";
import { encryptionReady, encryptionSecret, googleClient, microsoftClient } from "./env";
import { MailFailure } from "./errors";
import { refreshGoogleToken, refreshMicrosoftToken } from "./oauth";
import type { MailAccountView, MailProvider } from "./types";

export type { MailAccountView, MailProvider } from "./types";

export type MailSecrets = {
  provider: MailProvider;
  email: string;
  accessToken: string;
  refreshToken: string;
  password: string;
  imapHost: string;
  imapPort: number;
  smtpHost: string;
  smtpPort: number;
  username: string;
};

const ERRORS = new Set(["auth", "network", "config", "key"]);

function errorCode(value: string): MailAccountView["lastError"] {
  return ERRORS.has(value) ? (value as MailAccountView["lastError"]) : "";
}

function providerOf(value: string): MailAccountView["provider"] {
  return value === "gmail" || value === "microsoft" || value === "imap" ? value : "";
}

export async function mailAccountView(): Promise<MailAccountView> {
  const row = await prisma.mailAccount.findUnique({ where: { id: "default" } });
  const provider = providerOf(row?.provider ?? "");

  return {
    linked: Boolean(row?.email && provider),
    provider,
    email: row?.email ?? "",
    status: row?.status === "connected" || row?.status === "error" ? row.status : "",
    lastError: errorCode(row?.lastError ?? ""),
    lastSyncAt: row?.lastSyncAt ?? null,
  };
}

function seal(value: string): string {
  const secret = encryptionSecret();

  if (!secret) throw new MailFailure("key");
  if (!value) return "";

  return encryptSecret(value, secret);
}

function open(value: string): string {
  if (!value) return "";

  const secret = encryptionSecret();

  if (!secret) throw new MailFailure("key");

  return decryptSecret(value, secret);
}

export async function saveOAuthAccount(input: {
  provider: "gmail" | "microsoft";
  email: string;
  accessToken: string;
  refreshToken: string;
  expiresAt: Date;
}): Promise<void> {
  if (!encryptionReady()) throw new MailFailure("key");

  const data = {
    provider: input.provider,
    email: input.email,
    status: "connected",
    accessTokenEnc: seal(input.accessToken),
    refreshTokenEnc: seal(input.refreshToken),
    passwordEnc: "",
    tokenExpiresAt: input.expiresAt,
    lastError: "",
  };

  await prisma.mailAccount.upsert({
    where: { id: "default" },
    create: { id: "default", ...data },
    update: data,
  });
}

export async function saveImapAccount(input: {
  email: string;
  username: string;
  password: string;
  imapHost: string;
  imapPort: number;
  smtpHost: string;
  smtpPort: number;
}): Promise<void> {
  if (!encryptionReady()) throw new MailFailure("key");

  const data = {
    provider: "imap",
    email: input.email,
    status: "connected",
    accessTokenEnc: "",
    refreshTokenEnc: "",
    passwordEnc: seal(input.password),
    tokenExpiresAt: null,
    imapHost: input.imapHost,
    imapPort: input.imapPort,
    smtpHost: input.smtpHost,
    smtpPort: input.smtpPort,
    username: input.username,
    lastError: "",
  };

  await prisma.mailAccount.upsert({
    where: { id: "default" },
    create: { id: "default", ...data },
    update: data,
  });
}

export async function disconnectMailbox(): Promise<void> {
  await prisma.mailAccount.upsert({
    where: { id: "default" },
    create: { id: "default" },
    update: {
      provider: "",
      email: "",
      status: "",
      accessTokenEnc: "",
      refreshTokenEnc: "",
      passwordEnc: "",
      tokenExpiresAt: null,
      username: "",
      lastError: "",
    },
  });
}

export async function markMailboxError(code: MailAccountView["lastError"]): Promise<void> {
  await prisma.mailAccount.updateMany({
    where: { id: "default" },
    data: { status: "error", lastError: code },
  });
}

/** Decrypt the mailbox and refresh an OAuth access token when it is about to expire. */
export async function openMailbox(): Promise<MailSecrets | null> {
  const row = await prisma.mailAccount.findUnique({ where: { id: "default" } });
  const provider = providerOf(row?.provider ?? "");

  if (!row || !provider || !row.email) return null;

  const hasSecret = provider === "imap" ? Boolean(row.passwordEnc) : Boolean(row.refreshTokenEnc || row.accessTokenEnc);

  if (!hasSecret) return null;

  let accessToken = open(row.accessTokenEnc);
  let refreshToken = open(row.refreshTokenEnc);
  const password = open(row.passwordEnc);
  const expires = row.tokenExpiresAt?.getTime() ?? 0;

  if (provider !== "imap" && refreshToken && expires < Date.now() + 60_000) {
    const google = googleClient();
    const microsoft = microsoftClient();
    const next =
      provider === "gmail" && google
        ? await refreshGoogleToken({ refreshToken, clientId: google.id, clientSecret: google.secret })
        : provider === "microsoft" && microsoft
          ? await refreshMicrosoftToken({ refreshToken, clientId: microsoft.id, clientSecret: microsoft.secret })
          : null;

    if (!next) throw new MailFailure("config");

    accessToken = next.accessToken;
    refreshToken = next.refreshToken;
    await prisma.mailAccount.update({
      where: { id: "default" },
      data: {
        accessTokenEnc: seal(accessToken),
        refreshTokenEnc: seal(refreshToken),
        tokenExpiresAt: next.expiresAt,
        lastError: "",
        status: "connected",
      },
    });
  }

  return {
    provider,
    email: row.email,
    accessToken,
    refreshToken,
    password,
    imapHost: row.imapHost,
    imapPort: row.imapPort,
    smtpHost: row.smtpHost,
    smtpPort: row.smtpPort,
    username: row.username,
  };
}
