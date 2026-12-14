import Link from "next/link";
import { t } from "@/lib/i18n";

export function LandingPage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col px-6 py-16">
      <header>
        <Link
          href="/"
          className="text-sm font-semibold text-copper underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-copper"
        >
          {t("landing.brand")}
        </Link>
      </header>
      <section className="mt-16 border-t border-line pt-10">
        <p className="text-sm font-medium text-ink-soft">{t("landing.kicker")}</p>
        <h1 className="mt-3 text-4xl font-semibold tracking-tight sm:text-5xl">
          {t("landing.title")}
        </h1>
        <p className="mt-6 max-w-xl text-lg leading-relaxed text-ink-soft">
          {t("landing.body")}
        </p>
        <p className="mt-4 text-lg">{t("landing.trade")}</p>
      </section>
      <footer className="mt-auto pt-16 text-sm text-ink-soft">{t("landing.region")}</footer>
    </main>
  );
}
