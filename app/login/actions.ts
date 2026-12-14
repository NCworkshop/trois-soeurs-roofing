"use server";

import bcrypt from "bcryptjs";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { clearSessionCookie, setSessionCookie } from "@/lib/auth";
import type { MessageKey } from "@/lib/i18n";
import { loginBlocked, noteLoginFailure, noteLoginSuccess } from "@/lib/login-throttle";
import { prisma } from "@/lib/prisma";

let timingHash: string | null = null;

function padHash(): string {
  timingHash ??= bcrypt.hashSync("timing-pad", 12);
  return timingHash;
}

async function clientKey(): Promise<string> {
  const headerList = await headers();
  const forwarded = headerList.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || headerList.get("x-real-ip") || "local";
}

export type LoginState = { error: MessageKey } | null;

export async function loginAction(_prev: LoginState, formData: FormData): Promise<LoginState> {
  if (!process.env.SESSION_SECRET?.trim()) {
    return { error: "login.misconfigured" };
  }

  const key = await clientKey();

  if (loginBlocked(key)) {
    return { error: "login.limited" };
  }

  const username = String(formData.get("username") ?? "")
    .trim()
    .toLowerCase();
  const password = String(formData.get("password") ?? "");
  const user = await prisma.user.findUnique({ where: { username } });
  const matches = bcrypt.compareSync(password, user?.passwordHash ?? padHash());

  if (!user || !matches) {
    await noteLoginFailure(key);
    return { error: "login.invalid" };
  }

  if (!user.active) {
    await noteLoginFailure(key);
    return { error: "login.inactive" };
  }

  noteLoginSuccess(key);
  await setSessionCookie(user.id);
  redirect("/dashboard");
}

export async function logoutAction(): Promise<void> {
  await clearSessionCookie();
  redirect("/login");
}
