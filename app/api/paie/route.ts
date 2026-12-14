import { NextResponse } from "next/server";
import { denyUnlessAdmin } from "@/lib/access";
import { payrollCsv } from "@/lib/crew/payroll";
import { hoursInWindow, parseTorontoLocal, torontoWeek } from "@/lib/crew/time";
import { prisma } from "@/lib/prisma";

export async function GET(request: Request) {
  const denied = await denyUnlessAdmin();

  if (denied) return denied;

  const semaine = new URL(request.url).searchParams.get("semaine") ?? "";
  const noon = /^\d{4}-\d{2}-\d{2}$/.test(semaine) ? parseTorontoLocal(`${semaine}T12:00`) : null;
  const week = torontoWeek(noon ?? new Date());
  const now = new Date();
  const people = await prisma.user.findMany({ where: { active: true }, orderBy: { name: "asc" } });
  const punches = await prisma.timePunch.findMany({
    where: { startedAt: { lt: week.end }, OR: [{ endedAt: null }, { endedAt: { gt: week.start } }] },
  });
  const csv = payrollCsv(
    people.map((person) => ({
      name: person.name,
      username: person.username,
      week: week.label,
      hourlyCents: person.hourlyCostCents,
      hours: punches
        .filter((punch) => punch.userId === person.id)
        .reduce((sum, punch) => sum + hoursInWindow(punch.startedAt, punch.endedAt, week.start, week.end, now), 0),
    })),
  );

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="heures-${week.label}.csv"`,
    },
  });
}
