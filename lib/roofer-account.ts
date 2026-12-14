import bcrypt from "bcryptjs";
import { prisma } from "./prisma";

const DEFAULT_USERNAME = "admin";
const DEFAULT_NAME = "Administrateur";

export function rooferUsername(): string {
  const username = process.env.ROOFER_USERNAME?.trim().toLowerCase() || DEFAULT_USERNAME;
  return username;
}

export function rooferPassword(): string {
  return process.env.ROOFER_PASSWORD ?? "";
}

export async function syncRooferAccount(options: { required: boolean }): Promise<
  | { ok: true; username: string; created: boolean; rotated: boolean }
  | { ok: false; reason: "missing" }
> {
  const username = rooferUsername();
  const password = rooferPassword();
  const name = process.env.ROOFER_NAME?.trim() || DEFAULT_NAME;

  if (!password) {
    if (options.required || process.env.NODE_ENV === "production") {
      throw new Error("ROOFER_PASSWORD est requis en production.");
    }

    return { ok: false, reason: "missing" };
  }

  const named = await prisma.user.findUnique({ where: { username } });
  const existing = named ?? (await prisma.user.findFirst({ orderBy: { createdAt: "asc" } }));

  if (!existing) {
    await prisma.user.create({
      data: {
        username,
        name,
        passwordHash: bcrypt.hashSync(password, 12),
        role: "ADMIN",
        active: true,
      },
    });
    return { ok: true, username, created: true, rotated: false };
  }

  const samePassword = bcrypt.compareSync(password, existing.passwordHash);
  const unchanged =
    samePassword && existing.username === username && existing.name === name && existing.role === "ADMIN" && existing.active;

  if (!unchanged) {
    await prisma.user.update({
      where: { id: existing.id },
      data: {
        username,
        name,
        role: "ADMIN",
        active: true,
        passwordHash: samePassword ? existing.passwordHash : bcrypt.hashSync(password, 12),
      },
    });
  }

  return { ok: true, username, created: false, rotated: !samePassword };
}
