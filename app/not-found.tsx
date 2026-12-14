import Link from "next/link";
import { getI18n } from "@/lib/i18n/server";

export default async function NotFound() {
  const { t } = await getI18n();

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col px-6 py-16">
      <h1 className="text-4xl font-semibold tracking-tight">{t("notFound.title")}</h1>
      <p className="mt-6 max-w-xl text-lg leading-relaxed text-ink-soft">{t("notFound.body")}</p>
      <Link
        href="/"
        className="mt-8 w-fit text-copper underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-copper"
      >
        {t("notFound.home")}
      </Link>
    </main>
  );
}
