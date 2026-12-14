"use client";

import { useActionState, useMemo, useState } from "react";
import { saveQuoteLines } from "@/app/(app)/soumissions/estimate-actions";
import { daysFromLines, priceLines, type EstimateLine, type EstimateSummary } from "@/lib/estimate/calculate";
import { lineCopyFor } from "@/lib/estimate/lines";
import { parseDecimal } from "@/lib/estimate/number";
import { formatDays, formatMoney, formatNumber } from "@/lib/format";
import { useLocale, useT } from "@/lib/i18n/client";

const fieldClass =
  "screen-only w-24 rounded-md border border-line bg-white px-2 py-1 text-right text-ink outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-copper";

function moneyInput(cents: number): string {
  return (cents / 100).toFixed(2);
}

function quantityInput(quantity: number): string {
  return Number.isInteger(quantity) ? String(quantity) : String(quantity);
}

export function QuoteLinesForm({
  submissionId,
  lines,
  marginPercent,
  summary,
  readOnly,
  tpsNumber,
  tvqNumber,
}: {
  submissionId: string;
  lines: EstimateLine[];
  marginPercent: number;
  summary: EstimateSummary | null;
  readOnly: boolean;
  tpsNumber: string;
  tvqNumber: string;
}) {
  const t = useT();
  const locale = useLocale();
  const [state, action, pending] = useActionState(saveQuoteLines, null);
  const [drafts, setDrafts] = useState(() =>
    lines.map((line) => ({ code: line.code, quantity: quantityInput(line.quantity), price: moneyInput(line.unitPriceCents) })),
  );
  const [margin, setMargin] = useState(String(marginPercent));
  const priced = useMemo(() => {
    const parsed = [];

    for (const draft of drafts) {
      const quantity = parseDecimal(draft.quantity);
      const dollars = parseDecimal(draft.price);

      if (quantity == null || dollars == null || quantity < 0 || dollars < 0) return null;

      parsed.push({
        code: draft.code,
        quantity,
        unitPriceCents: Math.round(dollars * 100),
        amountCents: 0,
      });
    }

    const marginValue = parseDecimal(margin);

    if (marginValue == null || marginValue < 0 || marginValue > 100) return null;

    return priceLines(parsed, marginValue);
  }, [drafts, margin]);
  const days = summary && priced ? daysFromLines(priced.lines, summary) : summary?.days ?? 0;

  function setDraft(index: number, key: "quantity" | "price", value: string) {
    setDrafts((current) => current.map((draft, draftIndex) => (draftIndex === index ? { ...draft, [key]: value } : draft)));
  }

  return (
    <form action={action}>
      <input type="hidden" name="submissionId" value={submissionId} />
      {state && "error" in state ? (
        <p role="alert" className="mb-3 text-sm text-copper">
          {t(state.error)}
        </p>
      ) : null}
      {state && "saved" in state ? (
        <p role="status" className="no-print mb-3 text-sm">
          {t("quote.linesSaved")}
        </p>
      ) : null}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-line text-ink-soft">
            <tr>
              <th className="py-2 pr-3 text-left font-medium">{t("quote.item")}</th>
              <th className="py-2 pr-3 text-right font-medium">{t("quote.quantity")}</th>
              <th className="py-2 pl-3 text-left font-medium">{t("quote.unit")}</th>
              <th className="py-2 pl-3 text-right font-medium">{t("quote.unitPrice")}</th>
              <th className="py-2 pl-3 text-right font-medium">{t("quote.amount")}</th>
            </tr>
          </thead>
          <tbody>
            {drafts.map((draft, index) => {
              const copy = lineCopyFor(draft.code);
              const line = priced?.lines[index];

              return (
                <tr key={draft.code} className="border-b border-line">
                  <th className="py-2 pr-3 text-left font-medium">
                    {t(copy.label)}
                    <input type="hidden" name="lineCode" value={draft.code} />
                  </th>
                  <td className="py-2 pr-3 text-right">
                    {readOnly ? (
                      formatNumber(line?.quantity ?? 0, locale, Number.isInteger(line?.quantity ?? 0) ? 0 : 2)
                    ) : (
                      <>
                        <span className="print-only">{draft.quantity}</span>
                        <input
                          name="quantity"
                          value={draft.quantity}
                          onChange={(event) => setDraft(index, "quantity", event.target.value)}
                          inputMode="decimal"
                          aria-label={t("quote.quantity")}
                          className={fieldClass}
                        />
                      </>
                    )}
                  </td>
                  <td className="py-2 pl-3">{t(copy.unit)}</td>
                  <td className="py-2 pl-3 text-right">
                    {readOnly ? (
                      formatMoney(line?.unitPriceCents ?? 0, locale)
                    ) : (
                      <>
                        <span className="print-only">{draft.price}</span>
                        <input
                          name="unitPrice"
                          value={draft.price}
                          onChange={(event) => setDraft(index, "price", event.target.value)}
                          inputMode="decimal"
                          aria-label={t("quote.unitPrice")}
                          className={fieldClass}
                        />
                      </>
                    )}
                  </td>
                  <td className="py-2 pl-3 text-right">{line ? formatMoney(line.amountCents, locale) : t("quote.pending")}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {summary ? (
        <p className="mt-4 text-sm text-ink-soft">
          {t(days <= 1 ? "quote.durationOne" : "quote.durationMany", {
            days: formatDays(days, locale),
            crew: summary.crewSize,
          })}
        </p>
      ) : null}
      <table className="mt-4 w-full text-sm">
        <tbody>
          <tr className="border-t border-line">
            <th className="py-2 text-left font-medium">{t("quote.subtotal")}</th>
            <td className="py-2 text-right">{priced ? formatMoney(priced.directCents, locale) : t("quote.pending")}</td>
          </tr>
          <tr className="border-t border-line">
            <th className="py-2 text-left font-medium">
              {t("quote.margin", { percent: margin })}
              {readOnly ? null : (
                <input
                  name="marginPercent"
                  value={margin}
                  onChange={(event) => setMargin(event.target.value)}
                  inputMode="decimal"
                  aria-label={t("settings.fields.margin")}
                  className={`${fieldClass} no-print ml-3`}
                />
              )}
            </th>
            <td className="py-2 text-right">{priced ? formatMoney(priced.marginCents, locale) : t("quote.pending")}</td>
          </tr>
          <tr className="border-t border-line">
            <th className="py-2 text-left font-medium">{t("quote.pretax")}</th>
            <td className="py-2 text-right">{priced ? formatMoney(priced.pretaxCents, locale) : t("quote.pending")}</td>
          </tr>
          <tr className="border-t border-line">
            <th className="py-2 text-left font-medium">
              {t("quote.tps")}
              {tpsNumber ? (
                <span className="mt-1 block font-normal text-ink-soft">
                  {t("quote.tpsNumber")} {tpsNumber}
                </span>
              ) : null}
            </th>
            <td className="py-2 text-right">{priced ? formatMoney(priced.tpsCents, locale) : t("quote.pending")}</td>
          </tr>
          <tr className="border-t border-line">
            <th className="py-2 text-left font-medium">
              {t("quote.tvq")}
              {tvqNumber ? (
                <span className="mt-1 block font-normal text-ink-soft">
                  {t("quote.tvqNumber")} {tvqNumber}
                </span>
              ) : null}
            </th>
            <td className="py-2 text-right">{priced ? formatMoney(priced.tvqCents, locale) : t("quote.pending")}</td>
          </tr>
          <tr className="border-t border-line">
            <th className="py-2 text-left text-base font-semibold">{t("quote.total")}</th>
            <td className="py-2 text-right text-base font-semibold">
              {priced ? formatMoney(priced.totalCents, locale) : t("quote.pending")}
            </td>
          </tr>
        </tbody>
      </table>
      {readOnly ? (
        <input type="hidden" name="marginPercent" value={margin} />
      ) : (
        <button
          type="submit"
          disabled={pending || !priced}
          className="no-print mt-4 rounded-md bg-copper px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
        >
          {pending ? t("quote.savingLines") : t("quote.saveLines")}
        </button>
      )}
    </form>
  );
}
