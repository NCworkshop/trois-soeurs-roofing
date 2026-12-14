import { prisma } from "./prisma";

export async function getSettings() {
  return prisma.companySettings.upsert({
    where: { id: "default" },
    update: {},
    create: { id: "default", name: "Toitures Compagnons" },
  });
}
