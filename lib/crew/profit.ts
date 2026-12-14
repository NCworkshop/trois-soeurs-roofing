export type PunchSlice = {
  userId: string;
  name: string;
  hourlyCostCents: number;
  startedAt: Date;
  endedAt: Date | null;
};

export type Profit = {
  revenueCents: number;
  labourCents: number;
  materialCents: number;
  costCents: number;
  marginCents: number;
  marginPercent: number | null;
  estimatedHours: number;
  actualHours: number;
  zeroRateNames: string[];
};

export function quoteRevenue(input: {
  contractCents: number | null;
  submissions: Array<{ pretaxCents: number | null; createdAt: Date }>;
}): { cents: number; source: "contract" | "quote" | "none" } {
  if (input.contractCents != null) {
    return { cents: input.contractCents, source: "contract" };
  }

  const latest = [...input.submissions]
    .filter((item) => item.pretaxCents != null)
    .sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime())[0];

  if (!latest || latest.pretaxCents == null) {
    return { cents: 0, source: "none" };
  }

  return { cents: latest.pretaxCents, source: "quote" };
}

export function jobProfit(input: {
  revenueCents: number;
  estimatedHours: number;
  punches: PunchSlice[];
  materials: Array<{ quantity: number; unitCostCents: number }>;
  now: Date;
}): Profit {
  let labourCents = 0;
  let actualHours = 0;
  const zeroRateNames = new Set<string>();

  for (const punch of input.punches) {
    const end = punch.endedAt ?? input.now;
    const hours = Math.max(0, (end.getTime() - punch.startedAt.getTime()) / 3_600_000);
    actualHours += hours;
    labourCents += Math.round(hours * punch.hourlyCostCents);

    if (hours > 0 && punch.hourlyCostCents === 0) {
      zeroRateNames.add(punch.name);
    }
  }

  const materialCents = input.materials.reduce((sum, item) => sum + Math.round(item.quantity * item.unitCostCents), 0);
  const costCents = labourCents + materialCents;
  const marginCents = input.revenueCents - costCents;

  return {
    revenueCents: input.revenueCents,
    labourCents,
    materialCents,
    costCents,
    marginCents,
    marginPercent: input.revenueCents > 0 ? (marginCents / input.revenueCents) * 100 : null,
    estimatedHours: input.estimatedHours,
    actualHours,
    zeroRateNames: [...zeroRateNames],
  };
}
