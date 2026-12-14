"use client";

import { useActionState } from "react";
import { sendQuote } from "@/app/(app)/soumissions/actions";
import { useT } from "@/lib/i18n/client";

export function SendQuoteForm({ submissionId }: { submissionId: string }) {
  const t = useT();
  const [state, action, pending] = useActionState(sendQuote, null);

  return (
    <form action={action} className="no-print">
      <input type="hidden" name="submissionId" value={submissionId} />
      {state && "error" in state ? (
        <p role="alert" className="mb-3 text-sm text-copper">
          {t(state.error)}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={pending}
        className="rounded-md bg-copper px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
      >
        {pending ? t("quote.sending") : t("quote.send")}
      </button>
    </form>
  );
}
