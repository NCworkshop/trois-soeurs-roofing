export type SettingField = { key: string; value: string };

const SECRET = /password|apikey|secret|token|openai/i;

export function isSecretSettingKey(key: string): boolean {
  const compact = key.toLowerCase().replace(/[_\-\s.]/g, "");
  return SECRET.test(compact) || compact === "mailpassword" || compact === "openaikey";
}

export function secretFocus(key: string): { path: string; target: string } {
  const compact = key.toLowerCase().replace(/[_\-\s.]/g, "");
  if (compact.includes("password") || compact.includes("imap") || compact.includes("smtp") || compact.includes("mail")) {
    return { path: "/reglages#courriel", target: "mail-password" };
  }
  return { path: "/reglages#assistant", target: "openai-key" };
}

export function splitSettingFields(fields: SettingField[]): { safe: SettingField[]; secretTargets: string[] } {
  const safe: SettingField[] = [];
  const secretTargets: string[] = [];

  for (const field of fields) {
    if (isSecretSettingKey(field.key)) {
      secretTargets.push(secretFocus(field.key).target);
      continue;
    }
    safe.push({ key: field.key, value: field.value });
  }

  return { safe, secretTargets: [...new Set(secretTargets)] };
}

export function settingDiff(before: Record<string, string>, after: Record<string, string>): string[] {
  const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])].sort();
  const lines: string[] = [];

  for (const key of keys) {
    if (isSecretSettingKey(key)) continue;
    const left = before[key] ?? "";
    const right = after[key] ?? "";
    if (left === right) continue;
    lines.push(`${key} : ${left || "—"} → ${right || "—"}`);
  }

  return lines;
}

export function settingsUpdateSummary(changes: string[], secretAttempted: boolean, locale: "fr" | "en"): string {
  const changed = changes.length
    ? locale === "en"
      ? `Changed: ${changes.join("; ")}.`
      : `Modifié : ${changes.join(" ; ")}.`
    : locale === "en"
      ? "No setting changed."
      : "Aucun champ n'a changé.";
  if (!secretAttempted) return changed;
  const note =
    locale === "en"
      ? "A key or password cannot be saved from the conversation. The field is open so you can type it."
      : "Une clé ou un mot de passe ne peut pas être enregistré depuis la conversation. Le champ est ouvert pour que vous le tapiez.";
  return `${changed} ${note}`;
}
