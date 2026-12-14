"use client";

import { useActionState } from "react";
import { saveImapMailbox, syncMailboxAction, testMailboxAction, disconnectMailboxAction } from "@/app/(app)/reglages/mail-actions";
import { withBasePath } from "@/lib/base-path";
import { formatDateTime } from "@/lib/format";
import { useLocale, useT } from "@/lib/i18n/client";
import type { MailAccountView } from "@/lib/mail/types";

const fieldClass =
  "mt-1 w-full rounded-md border border-line bg-white px-3 py-2 text-ink outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-copper";

const providerKey = {
  gmail: "mail.providerGmail",
  microsoft: "mail.providerMicrosoft",
  imap: "mail.providerImap",
} as const;

export function MailSettings({
  account,
  encryptionReady,
  googleReady,
  microsoftReady,
  notice,
}: {
  account: MailAccountView;
  encryptionReady: boolean;
  googleReady: boolean;
  microsoftReady: boolean;
  notice: "ok" | "annule" | "erreur" | "cle" | "google" | "microsoft" | null;
}) {
  const t = useT();
  const locale = useLocale();
  const [imapState, saveImap, imapPending] = useActionState(saveImapMailbox, null);
  const [testState, testAction, testPending] = useActionState(testMailboxAction, null);
  const [syncState, syncAction, syncPending] = useActionState(syncMailboxAction, null);
  const status = account.status === "connected" ? t("mail.connected") : account.status === "error" ? t("mail.errorStatus") : t("mail.disconnected");
  const banner =
    notice === "ok"
      ? t("mail.oauthOk")
      : notice === "annule"
        ? t("mail.oauthDenied")
        : notice === "erreur"
          ? t("mail.authError")
          : notice === "cle"
            ? t("mail.needKey")
            : notice === "google"
              ? t("mail.needGoogle")
              : notice === "microsoft"
                ? t("mail.needMicrosoft")
                : null;

  return (
    <section className="mt-12 max-w-3xl">
      <h2 className="text-xl font-semibold">{t("mail.title")}</h2>
      <p className="mt-2 text-ink-soft">{t("mail.intro")}</p>
      <p className="mt-2 text-sm text-ink-soft">{t("mail.gmailNote")}</p>
      {banner ? (
        <p role="status" className="mt-4 rounded-md border border-line bg-card px-3 py-2 text-sm">
          {banner}
        </p>
      ) : null}
      {!encryptionReady ? <p className="mt-4 text-sm text-copper">{t("mail.needKey")}</p> : null}
      <div className="mt-4 rounded-md border border-line bg-card p-4">
        <p className="text-sm text-ink-soft">{status}</p>
        {account.linked ? (
          <>
            <p className="mt-1 font-medium">
              {t(providerKey[account.provider as keyof typeof providerKey])} · {account.email}
            </p>
            {account.lastSyncAt ? (
              <p className="mt-1 text-sm text-ink-soft">
                {t("mail.lastSync", { when: formatDateTime(new Date(account.lastSyncAt), locale) })}
              </p>
            ) : null}
            {account.lastError === "auth" ? <p className="mt-2 text-sm text-copper">{t("mail.authError")}</p> : null}
            {account.lastError === "network" ? <p className="mt-2 text-sm text-copper">{t("mail.networkError")}</p> : null}
            {account.lastError === "config" ? <p className="mt-2 text-sm text-copper">{t("mail.configError")}</p> : null}
            {account.lastError === "key" ? <p className="mt-2 text-sm text-copper">{t("mail.needKey")}</p> : null}
          </>
        ) : (
          <p className="mt-1">{t("mail.disconnected")}</p>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          <a href={withBasePath("/api/courriel/google/start")} className="rounded-md bg-copper px-4 py-2 text-sm font-semibold text-white">
            {t("mail.gmail")}
          </a>
          <a href={withBasePath("/api/courriel/microsoft/start")} className="rounded-md border border-line bg-white px-4 py-2 text-sm font-semibold">
            {t("mail.outlook")}
          </a>
        </div>
        {!googleReady ? <p className="mt-2 text-sm text-ink-soft">{t("mail.needGoogle")}</p> : null}
        {!microsoftReady ? <p className="mt-2 text-sm text-ink-soft">{t("mail.needMicrosoft")}</p> : null}
        {account.linked ? (
          <div className="mt-4 flex flex-wrap gap-2">
            <form action={testAction}>
              <button type="submit" disabled={testPending} className="rounded-md border border-line bg-white px-4 py-2 text-sm font-semibold disabled:opacity-60">
                {testPending ? t("mail.testing") : t("mail.test")}
              </button>
            </form>
            <form action={syncAction}>
              <button type="submit" disabled={syncPending} className="rounded-md border border-line bg-white px-4 py-2 text-sm font-semibold disabled:opacity-60">
                {syncPending ? t("mail.syncing") : t("mail.sync")}
              </button>
            </form>
            <form action={disconnectMailboxAction}>
              <button type="submit" className="rounded-md border border-line bg-white px-4 py-2 text-sm font-semibold text-copper">
                {t("mail.disconnect")}
              </button>
            </form>
          </div>
        ) : null}
        {testState && "error" in testState ? <p className="mt-3 text-sm text-copper">{t(testState.error)}</p> : null}
        {testState && "saved" in testState ? <p className="mt-3 text-sm">{t(testState.saved)}</p> : null}
        {syncState && "error" in syncState ? <p className="mt-3 text-sm text-copper">{t(syncState.error)}</p> : null}
        {syncState && "saved" in syncState ? <p className="mt-3 text-sm">{t(syncState.saved)}</p> : null}
      </div>
      <form action={saveImap} className="mt-6 grid gap-4 sm:grid-cols-2">
        <h3 className="text-sm font-semibold sm:col-span-2">{t("mail.manual")}</h3>
        {imapState && "error" in imapState ? (
          <p role="alert" className="rounded-md border border-line bg-card px-3 py-2 text-sm text-copper sm:col-span-2">
            {t(imapState.error)}
          </p>
        ) : null}
        {imapState && "saved" in imapState ? (
          <p role="status" className="rounded-md border border-line bg-card px-3 py-2 text-sm sm:col-span-2">
            {t(imapState.saved)}
          </p>
        ) : null}
        <label className="block text-sm font-medium sm:col-span-2">
          {t("mail.address")}
          <input name="email" type="email" autoComplete="email" required className={fieldClass} />
        </label>
        <label className="block text-sm font-medium">
          {t("mail.username")}
          <input name="username" autoComplete="username" className={fieldClass} />
        </label>
        <label className="block text-sm font-medium">
          {t("mail.password")}
          <input name="password" data-assistant="mail-password" type="password" autoComplete="current-password" required className={fieldClass} />
        </label>
        <label className="block text-sm font-medium">
          {t("mail.imapHost")}
          <input name="imapHost" required className={fieldClass} />
        </label>
        <label className="block text-sm font-medium">
          {t("mail.imapPort")}
          <input name="imapPort" inputMode="numeric" defaultValue="993" required className={fieldClass} />
        </label>
        <label className="block text-sm font-medium">
          {t("mail.smtpHost")}
          <input name="smtpHost" required className={fieldClass} />
        </label>
        <label className="block text-sm font-medium">
          {t("mail.smtpPort")}
          <input name="smtpPort" inputMode="numeric" defaultValue="587" required className={fieldClass} />
        </label>
        <button type="submit" disabled={imapPending} className="w-fit rounded-md bg-copper px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
          {imapPending ? t("mail.testing") : t("mail.saveImap")}
        </button>
      </form>
    </section>
  );
}
