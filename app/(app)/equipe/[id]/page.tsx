import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MemberForm } from "@/components/member-form";
import { requireAdmin } from "@/lib/access";
import { centsToInput } from "@/lib/crew/time";
import { getI18n } from "@/lib/i18n/server";
import { prisma } from "@/lib/prisma";
import { deferToRequest } from "@/lib/request";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("team.edit") };
}

export default async function EditMemberPage({ params }: { params: Promise<{ id: string }> }) {
  await deferToRequest();
  await requireAdmin();
  const { t } = await getI18n();
  const { id } = await params;
  const member = await prisma.user.findUnique({ where: { id } });

  if (!member) notFound();

  return (
    <main>
      <p className="text-sm">
        <Link href="/equipe" className="text-copper underline-offset-4 hover:underline">
          {t("team.back")}
        </Link>
      </p>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight">{member.name}</h1>
      <MemberForm
        member={{
          id: member.id,
          name: member.name,
          username: member.username,
          role: member.role,
          active: member.active,
          hourly: centsToInput(member.hourlyCostCents),
        }}
      />
    </main>
  );
}
