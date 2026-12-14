"use client";

import Link from "next/link";
import { useState } from "react";
import { startAutomaticQuote } from "@/app/(app)/soumissions/estimate-actions";
import { useT } from "@/lib/i18n/client";

export function StartAutomaticForm({ jobId, resumeId }: { jobId: string; resumeId: string | null }) {
  const t = useT();
  const [pending, setPending] = useState(false);

  if (resumeId) {
    return (
      <Link href={`/soumissions/${resumeId}`} className="inline-block rounded-md bg-copper px-4 py-2 text-sm font-semibold text-white">
        {t("quote.automaticResume")}
      </Link>
    );
  }

  return (
    <form action={startAutomaticQuote} onSubmit={() => setPending(true)}>
      <input type="hidden" name="jobId" value={jobId} />
      <button
        type="submit"
        disabled={pending}
        className="rounded-md bg-copper px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
      >
        {pending ? t("quote.automaticPending") : t("quote.automaticStart")}
      </button>
    </form>
  );
}
