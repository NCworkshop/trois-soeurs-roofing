"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { logoutAction } from "@/app/login/actions";
import { AssistantPanel } from "@/components/assistant-panel";
import { IntroTutorial } from "@/components/intro-tutorial";
import { useT } from "@/lib/i18n/client";
import type { MessageKey } from "@/lib/i18n";

const links = [
  { href: "/dashboard", label: "nav.dashboard", office: false },
  { href: "/chantiers", label: "nav.jobs", office: false },
  { href: "/clients", label: "nav.clients", office: true },
  { href: "/soumissions", label: "nav.quotes", office: true },
  { href: "/equipe", label: "nav.team", office: true },
  { href: "/reglages", label: "nav.settings", office: true },
] as const;

function roleKey(role: string): MessageKey {
  if (role === "ADMIN") return "roles.ADMIN";
  if (role === "FOREMAN") return "roles.FOREMAN";
  return "roles.EMPLOYEE";
}

function audienceFor(role: string): "admin" | "foreman" | "employee" {
  if (role === "ADMIN") return "admin";
  if (role === "FOREMAN") return "foreman";
  return "employee";
}

function isActive(pathname: string, href: string): boolean {
  if (href === "/dashboard") {
    return pathname === href;
  }

  return pathname === href || pathname.startsWith(`${href}/`);
}

export function Shell({
  name,
  role,
  introTutorialSeen,
  children,
}: {
  name: string;
  role: string;
  introTutorialSeen: boolean;
  children: ReactNode;
}) {
  const t = useT();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) {
      return;
    }

    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="min-h-dvh md:grid md:grid-cols-[16rem_1fr]">
      {open ? (
        <button
          type="button"
          className="fixed inset-0 z-40 bg-ink/40 md:hidden"
          aria-label={t("shell.closeMenu")}
          onClick={() => setOpen(false)}
        />
      ) : null}
      <aside
        className={`${open ? "translate-x-0" : "-translate-x-full"} no-print fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-line bg-panel px-4 py-6 transition-transform md:static md:translate-x-0`}
      >
        <Link href="/dashboard" className="px-2 text-sm font-semibold text-copper">
          {t("landing.brand")}
        </Link>
        <nav className="mt-8 flex flex-col gap-1" aria-label={t("nav.dashboard")}>
          {links.filter((link) => role === "ADMIN" || !link.office).map((link) => {
            const active = isActive(pathname, link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? "page" : undefined}
                className={`rounded-md px-3 py-2 text-sm font-medium ${active ? "bg-card text-copper" : "text-ink hover:bg-card/70"}`}
              >
                {t(link.label)}
              </Link>
            );
          })}
        </nav>
      </aside>
      <div className="min-w-0">
        <header className="no-print flex items-center justify-between gap-3 border-b border-line px-4 py-3 md:px-8">
          <button
            type="button"
            className="rounded-md border border-line bg-card px-3 py-2 text-sm font-medium md:hidden"
            aria-expanded={open}
            onClick={() => setOpen(true)}
          >
            {t("shell.openMenu")}
          </button>
          <p className="ml-auto text-right text-sm text-ink-soft">
            {name}
            <span className="mt-0.5 block text-xs">{t(roleKey(role))}</span>
          </p>
          <form action={logoutAction}>
            <button type="submit" className="text-sm font-semibold text-copper underline-offset-4 hover:underline">
              {t("shell.logout")}
            </button>
          </form>
        </header>
        <div className="px-4 py-6 md:px-8 md:py-8">{children}</div>
      </div>
      {role === "ADMIN" ? <AssistantPanel /> : null}
      <IntroTutorial seen={introTutorialSeen} audience={audienceFor(role)} />
    </div>
  );
}
