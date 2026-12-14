import type { ReactNode } from "react";
import { Shell } from "@/components/shell";
import { requireUser } from "@/lib/auth";
import { deferToRequest } from "@/lib/request";

export default async function AppLayout({ children }: { children: ReactNode }) {
  await deferToRequest();
  const user = await requireUser();

  return (
    <Shell name={user.name} role={user.role} introTutorialSeen={user.introTutorialSeen}>
      {children}
    </Shell>
  );
}
