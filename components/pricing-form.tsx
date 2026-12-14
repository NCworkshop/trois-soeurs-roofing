"use client";

import { useActionState } from "react";
import { savePricing } from "@/app/(app)/reglages/actions";
import { pricingFieldValue, pricingFields, pricingGroups } from "@/lib/estimate/fields";
import type { PricingSettings } from "@/lib/estimate/pricing";
import { useT } from "@/lib/i18n/client";

const fieldClass =
  "mt-1 w-full rounded-md border border-line bg-white px-3 py-2 text-ink outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-copper";

export function PricingForm({ pricing }: { pricing: PricingSettings }) {
  const t = useT();
  const [state, action, pending] = useActionState(savePricing, null);

  return (
    <form action={action} className="mt-12 max-w-3xl">
      <h2 className="text-xl font-semibold">{t("settings.pricingTitle")}</h2>
      <p className="mt-2 rounded-md border border-line bg-card px-3 py-2 text-sm">{t("settings.pricingDisclaimer")}</p>
      <p className="mt-3 text-sm text-ink-soft">{t("settings.labourHint")}</p>
      {state && "error" in state ? (
        <p role="alert" className="mt-4 rounded-md border border-line bg-card px-3 py-2 text-sm text-copper">
          {t(state.error)}
        </p>
      ) : null}
      {state && "saved" in state ? (
        <p role="status" className="mt-4 rounded-md border border-line bg-card px-3 py-2 text-sm">
          {t("settings.pricingSaved")}
        </p>
      ) : null}
      {pricingGroups.map((group) => (
        <fieldset key={group.id} className="mt-8">
          <legend className="text-sm font-semibold">{t(group.titleKey)}</legend>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            {pricingFields
              .filter((field) => field.group === group.id)
              .map((field) => (
                <label key={field.path} className="block text-sm font-medium">
                  {t(field.labelKey)}
                  <input
                    name={`pricing.${field.path}`}
                    data-assistant={field.path}
                    defaultValue={pricingFieldValue(pricing, field)}
                    inputMode="decimal"
                    min={field.min}
                    max={field.max}
                    step={field.step}
                    required
                    className={fieldClass}
                  />
                </label>
              ))}
          </div>
        </fieldset>
      ))}
      <button
        type="submit"
        disabled={pending}
        className="mt-6 rounded-md bg-copper px-4 py-2 font-semibold text-white disabled:opacity-60"
      >
        {pending ? t("settings.saving") : t("settings.save")}
      </button>
    </form>
  );
}
