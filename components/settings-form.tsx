"use client";

import { useActionState, useState } from "react";
import { saveSettings } from "@/app/(app)/reglages/actions";
import { useT } from "@/lib/i18n/client";

const fieldClass =
  "mt-1 w-full rounded-md border border-line bg-white px-3 py-2 text-ink outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-copper";

export function SettingsForm({
  name,
  rbqNumber,
  tpsNumber,
  tvqNumber,
}: {
  name: string;
  rbqNumber: string;
  tpsNumber: string;
  tvqNumber: string;
}) {
  const t = useT();
  const [state, action, pending] = useActionState(saveSettings, null);
  const [company, setCompany] = useState(name);
  const [rbq, setRbq] = useState(rbqNumber);
  const [tps, setTps] = useState(tpsNumber);
  const [tvq, setTvq] = useState(tvqNumber);

  return (
    <form action={action} className="mt-8 max-w-xl space-y-4">
      {state && "error" in state ? (
        <p role="alert" className="rounded-md border border-line bg-card px-3 py-2 text-sm text-copper">
          {t(state.error)}
        </p>
      ) : null}
      {state && "saved" in state ? (
        <p role="status" className="rounded-md border border-line bg-card px-3 py-2 text-sm">
          {t("settings.saved")}
        </p>
      ) : null}
      <label className="block text-sm font-medium">
        {t("settings.company")}
        <input name="name" data-assistant="company-name" value={company} onChange={(event) => setCompany(event.target.value)} required className={fieldClass} />
      </label>
      <label className="block text-sm font-medium">
        {t("settings.rbq")}
        <input name="rbqNumber" data-assistant="company-rbq" value={rbq} onChange={(event) => setRbq(event.target.value)} className={fieldClass} />
      </label>
      <label className="block text-sm font-medium">
        {t("settings.tps")}
        <input name="tpsNumber" data-assistant="company-tps" value={tps} onChange={(event) => setTps(event.target.value)} className={fieldClass} />
      </label>
      <label className="block text-sm font-medium">
        {t("settings.tvq")}
        <input name="tvqNumber" data-assistant="company-tvq" value={tvq} onChange={(event) => setTvq(event.target.value)} className={fieldClass} />
      </label>
      <button
        type="submit"
        disabled={pending}
        data-assistant="save-company"
        className="rounded-md bg-copper px-4 py-2 font-semibold text-white disabled:opacity-60"
      >
        {pending ? t("settings.saving") : t("settings.save")}
      </button>
    </form>
  );
}
