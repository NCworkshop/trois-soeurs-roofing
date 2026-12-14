import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { BASE_PATH } from "./base-path";
import { prisma } from "./prisma";
import { readSession, SESSION_COOKIE, SESSION_MAX_AGE, signSession } from "./session";

function sessionSecret(): string | null {
  const secret = process.env.SESSION_SECRET?.trim();
  return secret ? secret : null;
}

export function cookieSecure(): boolean {
  if (process.env.COOKIE_SECURE === "true") return true;
  if (process.env.COOKIE_SECURE === "false") return false;
  return process.env.NODE_ENV === "production";
}

export async function setSessionCookie(userId: string): Promise<void> {
  const secret = sessionSecret();

  if (!secret) {
    throw new Error("SESSION_SECRET est requis.");
  }

  const token = await signSession(userId, secret);
  const jar = await cookies();

  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: cookieSecure(),
    path: BASE_PATH,
    maxAge: SESSION_MAX_AGE,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const jar = await cookies();

  jar.set(SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: cookieSecure(),
    path: BASE_PATH,
    maxAge: 0,
  });
}

export async function currentUser() {
  const userId = await sessionUserId();

  if (!userId) {
    return null;
  }

  const user = await prisma.user.findUnique({ where: { id: userId } });

  if (!user?.active) {
    return null;
  }

  return user;
}

export async function sessionUserId(): Promise<string | null> {
  const secret = sessionSecret();

  if (!secret) {
    return null;
  }

  const token = (await cookies()).get(SESSION_COOKIE)?.value;

  if (!token) {
    return null;
  }

  const session = await readSession(token, secret);
  return session?.sub ?? null;
}

export async function requireUser() {
  const userId = await sessionUserId();

  if (!userId) {
    redirect("/login");
  }

  const user = await prisma.user.findUnique({ where: { id: userId } });

  if (!user?.active) {
    await clearSessionCookie();
    redirect("/login");
  }

  return user;
}
