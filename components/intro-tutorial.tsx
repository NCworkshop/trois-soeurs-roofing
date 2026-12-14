"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { completeIntroTutorial } from "@/app/(app)/reglages/actions";
import { useT } from "@/lib/i18n/client";
import type { MessageKey } from "@/lib/i18n";

const adminSteps: Array<{ title: MessageKey; body: MessageKey; href?: string }> = [
  { title: "tutorial.welcomeTitle", body: "tutorial.welcomeBody" },
  { title: "tutorial.companyTitle", body: "tutorial.companyBody", href: "/reglages#entreprise" },
  { title: "tutorial.pricingTitle", body: "tutorial.pricingBody", href: "/reglages#prix" },
  { title: "tutorial.assistantTitle", body: "tutorial.assistantBody", href: "/reglages#assistant" },
  { title: "tutorial.mailTitle", body: "tutorial.mailBody", href: "/reglages#courriel" },
  { title: "tutorial.finishTitle", body: "tutorial.finishBody", href: "/chantiers" },
];

function crewSteps(audience: "foreman" | "employee"): Array<{ title: MessageKey; body: MessageKey; href?: string }> {
  return [
    {
      title: "tutorial.crewWelcomeTitle",
      body: audience === "foreman" ? "tutorial.crewWelcomeForeman" : "tutorial.crewWelcomeEmployee",
      href: "/chantiers",
    },
    { title: "tutorial.crewSiteTitle", body: "tutorial.crewSiteBody", href: "/chantiers" },
    { title: "tutorial.crewMaterialsTitle", body: "tutorial.crewMaterialsBody" },
    { title: "tutorial.crewPunchTitle", body: "tutorial.crewPunchBody" },
    { title: "tutorial.crewFinishTitle", body: "tutorial.crewFinishBody" },
  ];
}

export function IntroTutorial({ seen, audience }: { seen: boolean; audience: "admin" | "foreman" | "employee" }) {
  const t = useT();
  const steps = audience === "admin" ? adminSteps : crewSteps(audience);
  const [open, setOpen] = useState(!seen);
  const [step, setStep] = useState(0);
  const [pending, setPending] = useState(false);
  const previousSeen = useRef(seen);
  const current = steps[step] ?? steps[0];

  useEffect(() => {
    if (seen) {
      setOpen(false);
    } else if (previousSeen.current) {
      setStep(0);
      setOpen(true);
    }

    previousSeen.current = seen;
  }, [seen]);

  async function close() {
    setPending(true);
    await completeIntroTutorial();
    setOpen(false);
    setPending(false);
  }

  if (!open || !current) return null;

  const last = step === steps.length - 1;

  return (
    <div className="no-print pointer-events-none fixed inset-x-0 bottom-0 z-50 flex justify-center p-4 md:justify-start md:p-8">
      <section
        role="dialog"
        aria-labelledby="intro-tutorial-title"
        className="pointer-events-auto w-full max-w-md rounded-md border border-line bg-card p-5 shadow-lg"
      >
        <p className="text-sm font-semibold text-copper">{t("tutorial.speaker")}</p>
        <p className="mt-1 text-xs text-ink-soft">{t("tutorial.step", { current: step + 1, total: steps.length })}</p>
        <h2 id="intro-tutorial-title" className="mt-3 text-xl font-semibold">
          {t(current.title)}
        </h2>
        <p className="mt-2 leading-relaxed text-ink-soft">{t(current.body)}</p>
        {current.href ? (
          <p className="mt-3">
            <Link href={current.href} className="text-sm font-semibold text-copper underline-offset-4 hover:underline">
              {t("tutorial.openSection")}
            </Link>
          </p>
        ) : null}
        <div className="mt-5 flex flex-wrap items-center gap-2">
          {step > 0 ? (
            <button type="button" className="rounded-md border border-line px-3 py-2 text-sm" onClick={() => setStep((value) => value - 1)}>
              {t("tutorial.back")}
            </button>
          ) : null}
          {last ? (
            <button type="button" disabled={pending} className="rounded-md bg-copper px-3 py-2 text-sm font-semibold text-white disabled:opacity-60" onClick={() => void close()}>
              {t("tutorial.done")}
            </button>
          ) : (
            <button type="button" className="rounded-md bg-copper px-3 py-2 text-sm font-semibold text-white" onClick={() => setStep((value) => value + 1)}>
              {t("tutorial.next")}
            </button>
          )}
          <button type="button" disabled={pending} className="ml-auto text-sm text-ink-soft underline-offset-4 hover:underline disabled:opacity-60" onClick={() => void close()}>
            {t("tutorial.skip")}
          </button>
        </div>
      </section>
    </div>
  );
}
