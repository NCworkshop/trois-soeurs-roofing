import type { Role } from "@/lib/crew/roles";
import { pricingFields } from "@/lib/estimate/fields";

type ConfirmRule = "never" | "always" | "deactivate";

const EVERYONE = ["ADMIN", "FOREMAN", "EMPLOYEE"] as const satisfies readonly Role[];
const OFFICE = ["ADMIN"] as const satisfies readonly Role[];

const POLICY: Record<string, { roles: readonly Role[]; confirm: ConfirmRule }> = {
  search_clients: { roles: OFFICE, confirm: "never" },
  search_jobs: { roles: EVERYONE, confirm: "never" },
  read_quote_total: { roles: OFFICE, confirm: "never" },
  prepare_quote: { roles: OFFICE, confirm: "always" },
  prepare_adjustment: { roles: OFFICE, confirm: "always" },
  prepare_send: { roles: OFFICE, confirm: "always" },
  confirm_pending: { roles: EVERYONE, confirm: "never" },
  cancel_pending: { roles: EVERYONE, confirm: "never" },
  navigate: { roles: EVERYONE, confirm: "never" },
  focus_field: { roles: EVERYONE, confirm: "never" },
  fill_field: { roles: EVERYONE, confirm: "never" },
  click_button: { roles: EVERYONE, confirm: "never" },
  punch_in: { roles: EVERYONE, confirm: "never" },
  punch_out: { roles: EVERYONE, confirm: "never" },
  log_work: { roles: EVERYONE, confirm: "never" },
  create_user: { roles: OFFICE, confirm: "always" },
  set_user_active: { roles: OFFICE, confirm: "deactivate" },
  export_payroll: { roles: OFFICE, confirm: "always" },
  read_settings: { roles: OFFICE, confirm: "never" },
  update_settings: { roles: OFFICE, confirm: "never" },
};

const FILL: Record<string, readonly string[]> = {
  ADMIN: ["work-body", "company-name", "company-rbq", "company-tps", "company-tvq", "team-name", "team-username", "team-password", "team-hourly"],
  FOREMAN: ["work-body"],
  EMPLOYEE: ["work-body"],
};

const CLICK: Record<string, readonly string[]> = {
  ADMIN: ["punch-in", "punch-out", "work-save", "new-job", "save-company", "save-team"],
  FOREMAN: ["punch-in", "punch-out", "work-save"],
  EMPLOYEE: ["punch-in", "punch-out", "work-save"],
};

export function toolAllowed(role: string, name: string): boolean {
  const policy = POLICY[name];
  if (!policy) return false;
  return (policy.roles as readonly string[]).includes(role);
}

export function toolNeedsConfirm(name: string, args: Record<string, unknown>): boolean {
  if (name.startsWith("delete_") || name === "clear_api_key") return true;
  const policy = POLICY[name];
  if (!policy) return true;
  if (policy.confirm === "always") return true;
  if (policy.confirm === "deactivate") return args.active === false;
  return false;
}

export function navigationAllowed(role: string, path: string): boolean {
  if (!path.startsWith("/") || path.startsWith("//") || path.includes("..") || path.includes("\\")) return false;
  const bare = path.split(/[?#]/)[0] ?? path;
  const office = /^\/(dashboard|chantiers|clients|soumissions|reglages|equipe|roofer-compagnon)(\/.*)?$/;
  const field = /^\/(dashboard|chantiers)(\/.*)?$/;
  if (role === "ADMIN") return office.test(bare);
  if (role === "FOREMAN" || role === "EMPLOYEE") return field.test(bare);
  return false;
}

export function targetAllowed(role: string, kind: "fill" | "click" | "focus", target: string): boolean {
  if (!/^[a-zA-Z0-9.-]{1,80}$/.test(target) || target.includes("..")) return false;
  if (isSecretTarget(target)) return role === "ADMIN" && kind === "focus";
  if (role === "ADMIN" && kind !== "click" && pricingFields.some((field) => field.path === target)) return true;
  const fill = FILL[role] ?? [];
  const click = CLICK[role] ?? [];
  if (kind === "click") return click.includes(target);
  if (kind === "focus") return fill.includes(target) || click.includes(target);
  return fill.includes(target);
}

function isSecretTarget(target: string): boolean {
  return target === "openai-key" || target === "mail-password";
}

export function toolNamesFor(role: string): string[] {
  return Object.keys(POLICY).filter((name) => toolAllowed(role, name) && name !== "confirm_pending");
}
