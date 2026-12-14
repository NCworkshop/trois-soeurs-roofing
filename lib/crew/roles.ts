export const ROLES = ["ADMIN", "FOREMAN", "EMPLOYEE"] as const;

export type Role = (typeof ROLES)[number];

export function isRole(value: string): value is Role {
  return (ROLES as readonly string[]).includes(value);
}

export function seesAllJobs(role: string): boolean {
  return role === "ADMIN" || role === "FOREMAN";
}

export function canSeeMoney(role: string): boolean {
  return role === "ADMIN";
}

export function canManageUsers(role: string): boolean {
  return role === "ADMIN";
}

export function canUseOffice(role: string): boolean {
  return role === "ADMIN";
}
