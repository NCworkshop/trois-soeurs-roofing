import { resolvePricing, type PricingSettings } from "./estimate/pricing";
import { prisma } from "./prisma";

export async function getSettings() {
  const settings = await prisma.companySettings.upsert({
    where: { id: "default" },
    update: {},
    create: { id: "default", name: "Toitures Compagnons" },
  });

  return { ...settings, pricing: resolvePricing(settings.pricingJson) satisfies PricingSettings };
}
