"use client";

import { htmlLang, t } from "@/lib/i18n";
import "./globals.css";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang={htmlLang}>
      <body className="bg-paper font-sans text-ink antialiased">
        <main className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col px-6 py-16">
          <h1 className="text-4xl font-semibold tracking-tight">{t("error.title")}</h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-ink-soft">{t("error.body")}</p>
          <button
            type="button"
            onClick={() => reset()}
            className="mt-8 w-fit text-copper underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-copper"
          >
            {t("error.retry")}
          </button>
        </main>
      </body>
    </html>
  );
}
