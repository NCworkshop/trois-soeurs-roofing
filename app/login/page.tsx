import type { Metadata } from "next";
import { getI18n } from "@/lib/i18n/server";
import { LoginForm } from "./login-form";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("login.title") };
}

export default async function LoginPage() {
  const { t } = await getI18n();

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-6 py-16">
      <p className="text-sm font-semibold text-copper">{t("landing.brand")}</p>
      <h1 className="mt-3 text-4xl font-semibold tracking-tight">{t("login.title")}</h1>
      <p className="mt-3 text-ink-soft">{t("login.intro")}</p>
      <LoginForm />
    </main>
  );
}
