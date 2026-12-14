import "server-only";

import { replayIntroTutorial, savePricing, saveSettings, setIntroTutorialSeen, setLocale } from "@/app/(app)/reglages/actions";
import { saveAssistantPrefs } from "@/app/(app)/reglages/assistant-actions";
import { disconnectMailboxAction, saveImapMailbox } from "@/app/(app)/reglages/mail-actions";
import type { UiCommand } from "@/components/assistant-ui";
import { pricingFieldValue, pricingFields } from "@/lib/estimate/fields";
import { getLocale } from "@/lib/i18n/server";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";
import { assistantPreferences } from "./secrets";
import { secretFocus, settingDiff, settingsUpdateSummary, type SettingField } from "./settings-change";

type Locale = "fr" | "en";

const COMPANY = ["name", "rbqNumber", "tpsNumber", "tvqNumber"] as const;
const PREFS = ["model", "voice", "responsesModel", "storeTranscripts"] as const;
const MAIL = ["mailEmail", "mailUsername", "imapHost", "imapPort", "smtpHost", "smtpPort"] as const;

function textOf(value: string): string {
  return value.trim();
}

function redirectTarget(error: unknown): string | null {
  if (typeof error !== "object" || error === null || !("digest" in error)) return null;
  const digest = String((error as { digest?: unknown }).digest);
  if (!digest.startsWith("NEXT_REDIRECT")) return null;
  return digest.split(";")[2] ?? "";
}

async function runRedirect(action: (form: FormData) => Promise<unknown>, form: FormData): Promise<void> {
  try {
    await action(form);
  } catch (error) {
    if (redirectTarget(error) != null) return;
    throw error;
  }
}

async function snapshot(userId: string): Promise<Record<string, string>> {
  const settings = await getSettings();
  const locale = await getLocale();
  const current = await prisma.user.findUnique({ where: { id: userId }, select: { introTutorialSeen: true } });
  const prefs = await assistantPreferences();
  const mail = await prisma.mailAccount.findUnique({ where: { id: "default" } });
  const values: Record<string, string> = {
    name: settings.name,
    rbqNumber: settings.rbqNumber,
    tpsNumber: settings.tpsNumber,
    tvqNumber: settings.tvqNumber,
    locale,
    tutorialSeen: current?.introTutorialSeen ? "true" : "false",
    model: prefs.model,
    voice: prefs.voice,
    responsesModel: prefs.responsesModel,
    storeTranscripts: prefs.storeTranscripts ? "true" : "false",
    openaiKey: prefs.source === "none" ? "absente" : "présente",
    mailboxProvider: mail?.provider || "aucune",
    mailEmail: mail?.email ?? "",
    mailUsername: mail?.username ?? "",
    imapHost: mail?.imapHost ?? "",
    imapPort: mail ? String(mail.imapPort) : "",
    smtpHost: mail?.smtpHost ?? "",
    smtpPort: mail ? String(mail.smtpPort) : "",
    mailPassword: mail?.passwordEnc ? "présent" : "absent",
  };

  for (const field of pricingFields) {
    values[field.path] = pricingFieldValue(settings.pricing, field);
  }

  return values;
}

function knownKey(key: string): boolean {
  if ((COMPANY as readonly string[]).includes(key)) return true;
  if ((PREFS as readonly string[]).includes(key)) return true;
  if ((MAIL as readonly string[]).includes(key)) return true;
  if (key === "locale" || key === "tutorialSeen" || key === "relaunchTutorial" || key === "mailboxProvider") return true;
  return pricingFields.some((field) => field.path === key);
}

function flag(value: string): boolean {
  return value === "true" || value === "1" || value === "oui" || value === "on";
}

function explain(key: string, locale: Locale): string {
  if (key === "settings.companyRequired") return locale === "en" ? "The company name is required." : "Le nom de l'entreprise est requis.";
  if (key === "settings.pricingInvalid") return locale === "en" ? "A price value is invalid." : "Une valeur de prix est invalide.";
  if (key === "mail.invalid") return locale === "en" ? "The mailbox details are invalid." : "Les détails de la boîte sont invalides.";
  if (key === "mail.needKey") return locale === "en" ? "The encryption key is missing on this server." : "La clé de chiffrement manque sur ce serveur.";
  if (key === "mail.authError") return locale === "en" ? "The mailbox refused the connection." : "La boîte a refusé la connexion.";
  if (key === "mail.networkError") return locale === "en" ? "The mailbox server did not respond." : "Le serveur de courriel n'a pas répondu.";
  if (key === "assistant.invalidKey") return locale === "en" ? "That assistant preference is invalid." : "Cette préférence de l'assistant est invalide.";
  return locale === "en" ? "The setting was not saved." : "Le réglage n'a pas été enregistré.";
}

export async function readSettingsSummary(userId: string): Promise<string> {
  const values = await snapshot(userId);
  const lines = Object.entries(values)
    .filter(([key]) => key !== "mailPassword")
    .map(([key, value]) => `${key}=${value || "—"}`);
  return lines.join("; ");
}

export async function applySettingsUpdate(
  fields: SettingField[],
  locale: Locale,
  userId: string,
): Promise<{ summary: string; ui?: UiCommand }> {
  const before = await snapshot(userId);
  const pricingPatch = new Map<string, string>();
  const companyPatch = new Map<string, string>();
  const prefPatch = new Map<string, string>();
  const mailPatch = new Map<string, string>();
  let localeValue: string | null = null;
  let tutorial: boolean | null = null;
  let relaunch = false;
  let provider: string | null = null;

  for (const field of fields) {
    if (!knownKey(field.key)) {
      return { summary: locale === "en" ? `Unknown setting: ${field.key}.` : `Réglage inconnu : ${field.key}.` };
    }
    const value = textOf(field.value);
    if ((COMPANY as readonly string[]).includes(field.key)) companyPatch.set(field.key, value);
    else if (pricingFields.some((item) => item.path === field.key)) pricingPatch.set(field.key, value);
    else if ((PREFS as readonly string[]).includes(field.key)) prefPatch.set(field.key, value);
    else if ((MAIL as readonly string[]).includes(field.key)) mailPatch.set(field.key, value);
    else if (field.key === "locale") localeValue = value;
    else if (field.key === "tutorialSeen") tutorial = flag(value);
    else if (field.key === "relaunchTutorial") relaunch = flag(value);
    else if (field.key === "mailboxProvider") provider = value;
  }

  if (localeValue != null && localeValue !== "fr" && localeValue !== "en") {
    return { summary: locale === "en" ? "Language must be fr or en." : "La langue doit être fr ou en." };
  }

  if (companyPatch.size) {
    const form = new FormData();
    for (const key of COMPANY) form.set(key, companyPatch.get(key) ?? before[key] ?? "");
    const result = await saveSettings(null, form);
    if (result && "error" in result) return { summary: explain(result.error, locale) };
  }

  if (pricingPatch.size) {
    const form = new FormData();
    for (const field of pricingFields) {
      form.set(`pricing.${field.path}`, pricingPatch.get(field.path) ?? before[field.path] ?? "");
    }
    const result = await savePricing(null, form);
    if (result && "error" in result) return { summary: explain(result.error, locale) };
  }

  if (prefPatch.size) {
    const form = new FormData();
    form.set("model", prefPatch.get("model") ?? before.model ?? "");
    form.set("voice", prefPatch.get("voice") ?? before.voice ?? "");
    form.set("responsesModel", prefPatch.get("responsesModel") ?? before.responsesModel ?? "");
    if (flag(prefPatch.get("storeTranscripts") ?? before.storeTranscripts ?? "false")) form.set("storeTranscripts", "on");
    const result = await saveAssistantPrefs(null, form);
    if (result && "error" in result) return { summary: explain(result.error, locale) };
  }

  if (localeValue) {
    const form = new FormData();
    form.set("locale", localeValue);
    await runRedirect(setLocale, form);
  }

  if (tutorial != null) {
    const form = new FormData();
    if (tutorial) form.set("seen", "on");
    await setIntroTutorialSeen(form);
  }

  if (relaunch) await runRedirect(replayIntroTutorial, new FormData());

  let ui: UiCommand | undefined;

  if (provider === "gmail" || provider === "microsoft") {
    ui = {
      type: "open",
      path: provider === "gmail" ? "/api/courriel/google/start" : "/api/courriel/microsoft/start",
    };
  } else if (provider === "disconnect" || provider === "aucune") {
    await disconnectMailboxAction();
  } else if (provider != null && provider !== "imap") {
    return { summary: locale === "en" ? "Mailbox must be gmail, microsoft, imap or disconnect." : "La boîte doit être gmail, microsoft, imap ou disconnect." };
  }

  if (provider !== "gmail" && provider !== "microsoft" && provider !== "disconnect" && provider !== "aucune" && (mailPatch.size || provider === "imap")) {
    const mail = await prisma.mailAccount.findUnique({ where: { id: "default" } });
    const form = new FormData();
    form.set("email", mailPatch.get("mailEmail") ?? mail?.email ?? "");
    form.set("username", mailPatch.get("mailUsername") ?? mail?.username ?? "");
    form.set("imapHost", mailPatch.get("imapHost") ?? mail?.imapHost ?? "");
    form.set("imapPort", mailPatch.get("imapPort") ?? (mail ? String(mail.imapPort) : "993"));
    form.set("smtpHost", mailPatch.get("smtpHost") ?? mail?.smtpHost ?? "");
    form.set("smtpPort", mailPatch.get("smtpPort") ?? (mail ? String(mail.smtpPort) : "587"));
    const result = await saveImapMailbox(null, form);
    if (result && "error" in result) {
      if (result.error === "mail.invalid" && !mail?.passwordEnc) {
        const focus = secretFocus("password");
        return {
          summary:
            locale === "en"
              ? "The mailbox password has to be typed in the field. It is open."
              : "Le mot de passe de la boîte doit être tapé dans le champ. Il est ouvert.",
          ui: { type: "navigate", path: focus.path, target: focus.target },
        };
      }
      return { summary: explain(result.error, locale) };
    }
  }

  if (provider === "gmail" || provider === "microsoft" || provider === "disconnect" || provider === "aucune") {
    const after = await snapshot(userId);
    const summary = settingsUpdateSummary(settingDiff(before, after), false, locale);
    if (provider === "gmail" || provider === "microsoft") {
      const opening = locale === "en" ? `Opening the ${provider} connection.` : `J'ouvre la connexion ${provider}.`;
      return { summary: `${summary} ${opening}`, ui };
    }
    return { summary, ui };
  }

  const after = await snapshot(userId);
  return { summary: settingsUpdateSummary(settingDiff(before, after), false, locale), ui };
}
