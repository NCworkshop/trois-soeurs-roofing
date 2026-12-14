"use server";

import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";
import { requireAdmin } from "@/lib/access";
import { dollarsToCents } from "@/lib/crew/time";
import { isRole, type Role } from "@/lib/crew/roles";
import type { MessageKey } from "@/lib/i18n";
import { prisma } from "@/lib/prisma";

export type MemberState = { error: MessageKey } | { saved: true } | null;

function text(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

function usernameOf(formData: FormData): string | null {
  const username = text(formData, "username").toLowerCase();

  if (!/^[a-z0-9][a-z0-9._-]{1,31}$/.test(username)) return null;

  return username;
}

async function keepsAnAdmin(userId: string, role: Role, active: boolean): Promise<boolean> {
  const current = await prisma.user.findUnique({ where: { id: userId }, select: { role: true, active: true } });

  if (!current) return false;
  if (current.role !== "ADMIN" || !current.active || (role === "ADMIN" && active)) return true;

  const others = await prisma.user.count({
    where: { role: "ADMIN", active: true, NOT: { id: userId } },
  });

  return others > 0;
}

export async function createMember(_prev: MemberState, formData: FormData): Promise<MemberState> {
  await requireAdmin();
  const name = text(formData, "name");
  const username = usernameOf(formData);
  const password = String(formData.get("password") ?? "");
  const role = text(formData, "role");
  const hourly = dollarsToCents(text(formData, "hourly"));

  if (!name || name.length > 80 || !username || !isRole(role) || hourly == null) {
    return { error: "team.invalid" };
  }

  if (password.length < 8) return { error: "team.passwordShort" };

  const taken = await prisma.user.findUnique({ where: { username }, select: { id: true } });

  if (taken) return { error: "team.usernameTaken" };

  await prisma.user.create({
    data: {
      name,
      username,
      role,
      hourlyCostCents: hourly,
      active: formData.get("active") === "on",
      passwordHash: bcrypt.hashSync(password, 12),
    },
  });
  revalidatePath("/equipe");
  return { saved: true };
}

export async function updateMember(_prev: MemberState, formData: FormData): Promise<MemberState> {
  await requireAdmin();
  const id = text(formData, "id");
  const name = text(formData, "name");
  const username = usernameOf(formData);
  const password = String(formData.get("password") ?? "");
  const role = text(formData, "role");
  const hourly = dollarsToCents(text(formData, "hourly"));
  const active = formData.get("active") === "on";

  if (!name || name.length > 80 || !username || !isRole(role) || hourly == null) {
    return { error: "team.invalid" };
  }

  if (password && password.length < 8) return { error: "team.passwordShort" };

  const current = await prisma.user.findUnique({ where: { id }, select: { id: true } });

  if (!current) return { error: "team.invalid" };
  if (!(await keepsAnAdmin(id, role, active))) return { error: "team.lastAdmin" };

  const taken = await prisma.user.findUnique({ where: { username }, select: { id: true } });

  if (taken && taken.id !== id) return { error: "team.usernameTaken" };

  await prisma.user.update({
    where: { id },
    data: {
      name,
      username,
      role,
      active,
      hourlyCostCents: hourly,
      ...(password ? { passwordHash: bcrypt.hashSync(password, 12) } : {}),
    },
  });
  revalidatePath("/equipe");
  revalidatePath(`/equipe/${id}`);
  return { saved: true };
}
