/**
 * Placeholder unit prices and productivity rates.
 * They are labelled "valeurs par défaut — à ajuster" in Réglages.
 * They are not market prices.
 */

export type PricingSettings = {
  wastePercent: { simple: number; moderate: number; complex: number };
  hoursPerSquare: { shingle: number; elastomer: number; tpo: number; metal: number };
  tearOffHoursPerSquarePerLayer: number;
  pitchMultipliers: { upTo4: number; upTo7: number; upTo9: number; upTo12: number; above: number };
  storeyMultipliers: { one: number; two: number; threePlus: number };
  crewSize: number;
  hoursPerDay: number;
  hourlyRateCents: number;
  marginPercent: number;
  bundlesPerSquare: number;
  shingleBundleCents: number;
  underlaymentSqFtPerRoll: number;
  underlaymentRollCents: number;
  iceWaterSqFtPerRoll: number;
  iceWaterWidthFt: number;
  iceWaterRollCents: number;
  starterLfPerBundle: number;
  starterBundleCents: number;
  ridgeCapLfPerBundle: number;
  ridgeCapBundleCents: number;
  dripEdgeFtPerPiece: number;
  dripEdgePieceCents: number;
  nailBoxesPerSquare: number;
  nailBoxCents: number;
  ventCents: number;
  chimneyFlashingCents: number;
  skylightFlashingCents: number;
  ridgeVentPerFootCents: number;
  elastomerSqFtPerRoll: number;
  elastomerBaseRollCents: number;
  elastomerCapRollCents: number;
  squaresPerPrimerPail: number;
  primerPailCents: number;
  tpoSqFtPerRoll: number;
  tpoRollCents: number;
  coverBoardSqFtPerSheet: number;
  coverBoardSheetCents: number;
  fastenerBoxesPerSquare: number;
  fastenerBoxCents: number;
  metalPanelPerSquareCents: number;
  metalScrewBoxesPerSquare: number;
  metalScrewBoxCents: number;
  squaresPerClosureBox: number;
  closureBoxCents: number;
  containerCents: number;
  disposalPerSquarePerLayerCents: number;
  travelCents: number;
  permitCents: number;
};

export const defaultPricing: PricingSettings = {
  wastePercent: { simple: 10, moderate: 15, complex: 20 },
  hoursPerSquare: { shingle: 2, elastomer: 2.5, tpo: 2.2, metal: 2.8 },
  tearOffHoursPerSquarePerLayer: 0.8,
  pitchMultipliers: { upTo4: 1, upTo7: 1.15, upTo9: 1.35, upTo12: 1.6, above: 2 },
  storeyMultipliers: { one: 1, two: 1.15, threePlus: 1.35 },
  crewSize: 3,
  hoursPerDay: 8,
  hourlyRateCents: 7500,
  marginPercent: 20,
  bundlesPerSquare: 3,
  shingleBundleCents: 4500,
  underlaymentSqFtPerRoll: 1000,
  underlaymentRollCents: 12000,
  iceWaterSqFtPerRoll: 200,
  iceWaterWidthFt: 6,
  iceWaterRollCents: 15000,
  starterLfPerBundle: 100,
  starterBundleCents: 4000,
  ridgeCapLfPerBundle: 25,
  ridgeCapBundleCents: 5500,
  dripEdgeFtPerPiece: 10,
  dripEdgePieceCents: 1200,
  nailBoxesPerSquare: 1,
  nailBoxCents: 3500,
  ventCents: 4500,
  chimneyFlashingCents: 18000,
  skylightFlashingCents: 25000,
  ridgeVentPerFootCents: 800,
  elastomerSqFtPerRoll: 100,
  elastomerBaseRollCents: 12000,
  elastomerCapRollCents: 16000,
  squaresPerPrimerPail: 5,
  primerPailCents: 8000,
  tpoSqFtPerRoll: 1000,
  tpoRollCents: 90000,
  coverBoardSqFtPerSheet: 32,
  coverBoardSheetCents: 2500,
  fastenerBoxesPerSquare: 1,
  fastenerBoxCents: 4000,
  metalPanelPerSquareCents: 45000,
  metalScrewBoxesPerSquare: 1,
  metalScrewBoxCents: 5000,
  squaresPerClosureBox: 5,
  closureBoxCents: 3500,
  containerCents: 45000,
  disposalPerSquarePerLayerCents: 2500,
  travelCents: 7500,
  permitCents: 15000,
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function mergeNumbers<T>(base: T, override: unknown): T {
  if (typeof base === "number") {
    return (typeof override === "number" && Number.isFinite(override) ? override : base) as T;
  }

  if (isRecord(base)) {
    const source = isRecord(override) ? override : {};
    const merged: Record<string, unknown> = {};

    for (const key of Object.keys(base)) {
      merged[key] = mergeNumbers(base[key], source[key]);
    }

    return merged as T;
  }

  return base;
}

export function resolvePricing(raw: string | null | undefined): PricingSettings {
  if (!raw?.trim()) {
    return structuredClone(defaultPricing);
  }

  try {
    return mergeNumbers(defaultPricing, JSON.parse(raw) as unknown);
  } catch {
    return structuredClone(defaultPricing);
  }
}

export function readPricingPath(pricing: PricingSettings, path: string): number {
  const parts = path.split(".");
  let node: unknown = pricing;

  for (const part of parts) {
    if (!isRecord(node) || !(part in node)) {
      throw new Error(`Champ de prix inconnu : ${path}`);
    }

    node = node[part];
  }

  if (typeof node !== "number" || !Number.isFinite(node)) {
    throw new Error(`Champ de prix inconnu : ${path}`);
  }

  return node;
}

export function writePricingPath(pricing: PricingSettings, path: string, value: number): void {
  const parts = path.split(".");
  let node: unknown = pricing;

  for (const part of parts.slice(0, -1)) {
    if (!isRecord(node) || !(part in node)) {
      throw new Error(`Champ de prix inconnu : ${path}`);
    }

    node = node[part];
  }

  const leaf = parts[parts.length - 1];

  if (!leaf || !isRecord(node) || !(leaf in node) || typeof node[leaf] !== "number") {
    throw new Error(`Champ de prix inconnu : ${path}`);
  }

  node[leaf] = value;
}
