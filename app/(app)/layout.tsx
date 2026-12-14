import type { ReactNode } from "react";
import { Shell } from "@/components/shell";
import { requireUser } from "@/lib/auth";
import { deferToRequest } from "@/lib/request";
import { getSettings } from "@/lib/settings";

export default async function AppLayout({ children }: { children: ReactNode }) {
  await deferToRequest();
  const user = await requireUser();
  const settings = await getSettings();

  return (
    <Shell name={user.name} introTutorialSeen={settings.introTutorialSeen}>
      {children}
    </Shell>
  );
}
