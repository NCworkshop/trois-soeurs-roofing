"use client";

import { useActionState } from "react";
import { createMember, updateMember, type MemberState } from "@/app/(app)/equipe/actions";
import { ROLES } from "@/lib/crew/roles";
import { useT } from "@/lib/i18n/client";
import type { MessageKey } from "@/lib/i18n";

const fieldClass =
  "mt-1 w-full rounded-md border border-line bg-white px-3 py-2 text-ink outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-copper";

function roleKey(role: string): MessageKey {
  if (role === "FOREMAN") return "roles.FOREMAN";
  if (role === "EMPLOYEE") return "roles.EMPLOYEE";
  return "roles.ADMIN";
}

export function MemberForm({
  member,
}: {
  member?: {
    id: string;
    name: string;
    username: string;
    role: string;
    active: boolean;
    hourly: string;
  };
}) {
  const t = useT();
  const action = member ? updateMember : createMember;
  const [state, formAction, pending] = useActionState(action, null as MemberState);

  return (
    <form action={formAction} className="mt-6 max-w-xl space-y-4">
      {member ? <input type="hidden" name="id" value={member.id} /> : null}
      {state && "error" in state ? (
        <p role="alert" className="rounded-md border border-line bg-card px-3 py-2 text-sm text-copper">
          {t(state.error)}
        </p>
      ) : null}
      {state && "saved" in state ? (
        <p role="status" className="rounded-md border border-line bg-card px-3 py-2 text-sm">
          {t("team.saved")}
        </p>
      ) : null}
      <label className="block text-sm font-medium">
        {t("team.name")}
        <input name="name" data-assistant="team-name" required defaultValue={member?.name ?? ""} className={fieldClass} />
      </label>
      <label className="block text-sm font-medium">
        {t("team.username")}
        <input name="username" data-assistant="team-username" required autoCapitalize="none" defaultValue={member?.username ?? ""} className={fieldClass} />
      </label>
      <label className="block text-sm font-medium">
        {t("team.password")}
        <input name="password" data-assistant="team-password" type="password" autoComplete="new-password" required={!member} className={fieldClass} />
        <span className="mt-1 block font-normal text-ink-soft">{t("team.passwordHint")}</span>
      </label>
      <label className="block text-sm font-medium">
        {t("team.role")}
        <select name="role" defaultValue={member?.role ?? "EMPLOYEE"} className={fieldClass}>
          {ROLES.map((role) => (
            <option key={role} value={role}>
              {t(roleKey(role))}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-sm font-medium">
        {t("team.hourly")}
        <input name="hourly" data-assistant="team-hourly" inputMode="decimal" required defaultValue={member?.hourly ?? "0.00"} className={fieldClass} />
        <span className="mt-1 block font-normal text-ink-soft">{t("team.hourlyHint")}</span>
      </label>
      <label className="flex items-center gap-2 text-sm font-medium">
        <input type="checkbox" name="active" defaultChecked={member?.active ?? true} />
        {t("team.active")}
      </label>
      <button type="submit" data-assistant="save-team" disabled={pending} className="rounded-md bg-copper px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
        {t("team.save")}
      </button>
    </form>
  );
}
