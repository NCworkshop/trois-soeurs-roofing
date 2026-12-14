import type { Metadata } from "next";
import { LoginForm } from "./login-form";
import { t } from "@/lib/i18n";

export const metadata: Metadata = {
  title: t("login.title"),
};

export default function LoginPage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-6 py-16">
      <p className="text-sm font-semibold text-copper">{t("landing.brand")}</p>
      <h1 className="mt-3 text-4xl font-semibold tracking-tight">{t("login.title")}</h1>
      <p className="mt-3 text-ink-soft">{t("login.intro")}</p>
      <LoginForm />
    </main>
  );
}
