"use client";

import { useT } from "@/lib/i18n/client";
import { statusLabel } from "@/lib/labels";

const tones: Record<string, string> = {
  DRAFT: "bg-stone-200 text-stone-800",
  SUBMITTED: "bg-amber-100 text-amber-950",
  SENT: "bg-orange-100 text-orange-950",
  WON: "bg-lime-100 text-lime-950",
  LOST: "bg-red-100 text-red-950",
};

export function StatusBadge({
  status,
}: {
  status: "DRAFT" | "SUBMITTED" | "SENT" | "WON" | "LOST";
}) {
  const t = useT();

  return (
    <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${tones[status]}`}>
      {statusLabel(status, t)}
    </span>
  );
}
