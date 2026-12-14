import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import { currentUser, requireUser } from "@/lib/auth";
import { canUseOffice, seesAllJobs } from "@/lib/crew/roles";
import { prisma } from "@/lib/prisma";

export async function requireAdmin() {
  const user = await requireUser();

  if (!canUseOffice(user.role)) {
    redirect("/dashboard");
  }

  return user;
}

export async function assistantApiUser() {
  const user = await currentUser();

  if (!user) {
    return { user: null, response: NextResponse.json({ error: "auth" }, { status: 401 }) };
  }

  return { user, response: null };
}

export async function denyUnlessAdmin(): Promise<NextResponse | null> {
  const user = await currentUser();

  if (!user) {
    return NextResponse.json({ error: "auth" }, { status: 401 });
  }

  if (!canUseOffice(user.role)) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  return null;
}

export function jobFilterFor(user: { id: string; role: string }) {
  if (seesAllJobs(user.role)) {
    return {};
  }

  return { assignments: { some: { userId: user.id } } };
}

export async function canSeeJob(user: { id: string; role: string }, jobId: string): Promise<boolean> {
  const job = await prisma.job.findFirst({
    where: { id: jobId, ...jobFilterFor(user) },
    select: { id: true },
  });

  return Boolean(job);
}
