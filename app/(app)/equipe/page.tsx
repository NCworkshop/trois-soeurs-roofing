import type { Metadata } from "next";
import Link from "next/link";
import { MemberForm } from "@/components/member-form";
import { requireAdmin } from "@/lib/access";
import { formatMoney } from "@/lib/format";
import { getI18n } from "@/lib/i18n/server";
import type { MessageKey } from "@/lib/i18n";
import { prisma } from "@/lib/prisma";
import { deferToRequest } from "@/lib/request";
import { rooferUsername } from "@/lib/roofer-account";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("team.title") };
}

function roleKey(role: string): MessageKey {
  if (role === "FOREMAN") return "roles.FOREMAN";
  if (role === "EMPLOYEE") return "roles.EMPLOYEE";
  return "roles.ADMIN";
}

export default async function TeamPage() {
  await deferToRequest();
  await requireAdmin();
  const { t, locale } = await getI18n();
  const members = await prisma.user.findMany({ orderBy: { name: "asc" } });
  const startup = rooferUsername();

  return (
    <main>
      <h1 className="text-3xl font-semibold tracking-tight">{t("team.title")}</h1>
      <p className="mt-2 max-w-2xl text-ink-soft">{t("team.intro")}</p>
      <p className="mt-2 max-w-2xl text-sm text-ink-soft">{t("team.bootstrap")}</p>
      <ul className="mt-8 divide-y divide-line rounded-md border border-line bg-card">
        {members.map((member) => (
          <li key={member.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <div>
              <p className="font-medium">
                {member.name}
                {member.username === startup ? <span className="ml-2 text-xs text-ink-soft">{t("team.startup")}</span> : null}
              </p>
              <p className="text-sm text-ink-soft">
                {member.username} · {t(roleKey(member.role))} · {formatMoney(member.hourlyCostCents, locale)}
                {member.active ? "" : ` · ${t("team.inactive")}`}
              </p>
            </div>
            <Link href={`/equipe/${member.id}`} className="text-sm font-semibold text-copper underline-offset-4 hover:underline">
              {t("team.edit")}
            </Link>
          </li>
        ))}
      </ul>
      <section className="mt-10">
        <h2 className="text-xl font-semibold">{t("team.create")}</h2>
        <MemberForm />
      </section>
    </main>
  );
}
