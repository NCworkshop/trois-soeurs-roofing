"use client";

import { useActionState } from "react";
import { sendClientMessage } from "@/app/(app)/reglages/mail-actions";
import { useT } from "@/lib/i18n/client";

const fieldClass =
  "mt-1 w-full rounded-md border border-line bg-white px-3 py-2 text-ink outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-copper";

export function MailCompose({ clientId, jobId }: { clientId: string; jobId: string }) {
  const t = useT();
  const [state, action, pending] = useActionState(sendClientMessage, null);

  return (
    <form action={action} className="mt-6 space-y-3">
      <input type="hidden" name="clientId" value={clientId} />
      <input type="hidden" name="jobId" value={jobId} />
      {state && "error" in state ? (
        <p role="alert" className="rounded-md border border-line bg-card px-3 py-2 text-sm text-copper">
          {t(state.error)}
        </p>
      ) : null}
      {state && "saved" in state ? (
        <p role="status" className="rounded-md border border-line bg-card px-3 py-2 text-sm">
          {t(state.saved)}
        </p>
      ) : null}
      <label className="block text-sm font-medium">
        {t("mail.subject")}
        <input name="subject" required maxLength={200} className={fieldClass} />
      </label>
      <label className="block text-sm font-medium">
        {t("mail.body")}
        <textarea name="body" required rows={4} maxLength={5000} className={fieldClass} />
      </label>
      <button type="submit" disabled={pending} className="rounded-md bg-copper px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
        {pending ? t("mail.sending") : t("mail.send")}
      </button>
    </form>
  );
}
