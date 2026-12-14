"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cookieSecure, requireUser } from "@/lib/auth";
import { BASE_PATH } from "@/lib/base-path";
import { pricingFromForm } from "@/lib/estimate/fields";
import type { MessageKey } from "@/lib/i18n";
import { LOCALE_COOKIE, LOCALE_MAX_AGE, parseLocale } from "@/lib/i18n";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";

export type SettingsState = { error: MessageKey } | { saved: true } | null;

function text(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

export async function saveSettings(_prev: SettingsState, formData: FormData): Promise<SettingsState> {
  await requireUser();
  const name = text(formData, "name");

  if (!name) return { error: "settings.companyRequired" };

  await getSettings();
  await prisma.companySettings.update({
    where: { id: "default" },
    data: {
      name,
      rbqNumber: text(formData, "rbqNumber"),
      tpsNumber: text(formData, "tpsNumber"),
      tvqNumber: text(formData, "tvqNumber"),
    },
  });

  return { saved: true };
}

export async function savePricing(_prev: SettingsState, formData: FormData): Promise<SettingsState> {
  await requireUser();
  const pricing = pricingFromForm(formData);

  if (!pricing) return { error: "settings.pricingInvalid" };

  await getSettings();
  await prisma.companySettings.update({
    where: { id: "default" },
    data: { pricingJson: JSON.stringify(pricing) },
  });

  return { saved: true };
}

export async function completeIntroTutorial(): Promise<void> {
  await requireUser();
  await getSettings();
  await prisma.companySettings.update({
    where: { id: "default" },
    data: { introTutorialSeen: true },
  });
  revalidatePath("/", "layout");
}

export async function setIntroTutorialSeen(formData: FormData): Promise<void> {
  await requireUser();
  await getSettings();
  await prisma.companySettings.update({
    where: { id: "default" },
    data: { introTutorialSeen: formData.get("seen") === "on" },
  });
  revalidatePath("/", "layout");
  revalidatePath("/reglages");
}

export async function replayIntroTutorial(): Promise<void> {
  await requireUser();
  await getSettings();
  await prisma.companySettings.update({
    where: { id: "default" },
    data: { introTutorialSeen: false },
  });
  revalidatePath("/", "layout");
  redirect("/dashboard");
}

export async function setLocale(formData: FormData): Promise<void> {
  await requireUser();
  const locale = parseLocale(text(formData, "locale"));
  const jar = await cookies();

  jar.set(LOCALE_COOKIE, locale, {
    httpOnly: false,
    sameSite: "lax",
    secure: cookieSecure(),
    path: BASE_PATH,
    maxAge: LOCALE_MAX_AGE,
  });

  redirect("/reglages?langue=1");
}
