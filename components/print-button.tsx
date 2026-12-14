"use client";

import { useT } from "@/lib/i18n/client";

export function PrintButton() {
  const t = useT();
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="no-print rounded-md border border-line bg-card px-4 py-2 text-sm font-semibold"
    >
      {t("quote.print")}
    </button>
  );
}
