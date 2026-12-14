"use client";

import { t } from "@/lib/i18n";

export function PrintButton() {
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
