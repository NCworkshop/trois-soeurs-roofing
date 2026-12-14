import type { MessageKey } from "@/lib/i18n";
import { parseDecimal } from "./number";
import { defaultPricing, readPricingPath, writePricingPath, type PricingSettings } from "./pricing";

export type PricingGroupId = "labour" | "shingle" | "elastomer" | "tpo" | "metal" | "accessories" | "fees";

export type PricingField = {
  path: string;
  group: PricingGroupId;
  labelKey: MessageKey;
  money: boolean;
  min: number;
  max: number;
  step: number;
  /** Divisors in the quantity formulas. Zero would break the calculation. */
  positive?: boolean;
};

export const pricingGroups: Array<{ id: PricingGroupId; titleKey: MessageKey }> = [
  { id: "labour", titleKey: "settings.groupLabour" },
  { id: "shingle", titleKey: "settings.groupShingle" },
  { id: "elastomer", titleKey: "settings.groupElastomer" },
  { id: "tpo", titleKey: "settings.groupTpo" },
  { id: "metal", titleKey: "settings.groupMetal" },
  { id: "accessories", titleKey: "settings.groupAccessories" },
  { id: "fees", titleKey: "settings.groupFees" },
];

export const pricingFields: PricingField[] = [
  { path: "wastePercent.simple", group: "labour", labelKey: "settings.fields.wasteSimple", money: false, min: 0, max: 100, step: 0.5 },
  { path: "wastePercent.moderate", group: "labour", labelKey: "settings.fields.wasteModerate", money: false, min: 0, max: 100, step: 0.5 },
  { path: "wastePercent.complex", group: "labour", labelKey: "settings.fields.wasteComplex", money: false, min: 0, max: 100, step: 0.5 },
  { path: "hoursPerSquare.shingle", group: "labour", labelKey: "settings.fields.hoursShingle", money: false, min: 0, max: 1000, step: 0.1 },
  { path: "hoursPerSquare.elastomer", group: "labour", labelKey: "settings.fields.hoursElastomer", money: false, min: 0, max: 1000, step: 0.1 },
  { path: "hoursPerSquare.tpo", group: "labour", labelKey: "settings.fields.hoursTpo", money: false, min: 0, max: 1000, step: 0.1 },
  { path: "hoursPerSquare.metal", group: "labour", labelKey: "settings.fields.hoursMetal", money: false, min: 0, max: 1000, step: 0.1 },
  { path: "tearOffHoursPerSquarePerLayer", group: "labour", labelKey: "settings.fields.tearOffHours", money: false, min: 0, max: 1000, step: 0.1 },
  { path: "pitchMultipliers.upTo4", group: "labour", labelKey: "settings.fields.pitchUpTo4", money: false, min: 0, max: 20, step: 0.05 },
  { path: "pitchMultipliers.upTo7", group: "labour", labelKey: "settings.fields.pitchUpTo7", money: false, min: 0, max: 20, step: 0.05 },
  { path: "pitchMultipliers.upTo9", group: "labour", labelKey: "settings.fields.pitchUpTo9", money: false, min: 0, max: 20, step: 0.05 },
  { path: "pitchMultipliers.upTo12", group: "labour", labelKey: "settings.fields.pitchUpTo12", money: false, min: 0, max: 20, step: 0.05 },
  { path: "pitchMultipliers.above", group: "labour", labelKey: "settings.fields.pitchAbove", money: false, min: 0, max: 20, step: 0.05 },
  { path: "storeyMultipliers.one", group: "labour", labelKey: "settings.fields.storeyOne", money: false, min: 0, max: 20, step: 0.05 },
  { path: "storeyMultipliers.two", group: "labour", labelKey: "settings.fields.storeyTwo", money: false, min: 0, max: 20, step: 0.05 },
  { path: "storeyMultipliers.threePlus", group: "labour", labelKey: "settings.fields.storeyThree", money: false, min: 0, max: 20, step: 0.05 },
  { path: "crewSize", group: "labour", labelKey: "settings.fields.crewSize", money: false, min: 1, max: 40, step: 1, positive: true },
  { path: "hoursPerDay", group: "labour", labelKey: "settings.fields.hoursPerDay", money: false, min: 0, max: 24, step: 0.5, positive: true },
  { path: "hourlyRateCents", group: "labour", labelKey: "settings.fields.hourlyRate", money: true, min: 0, max: 1_000_000, step: 0.01 },
  { path: "marginPercent", group: "labour", labelKey: "settings.fields.margin", money: false, min: 0, max: 100, step: 0.5 },
  { path: "bundlesPerSquare", group: "shingle", labelKey: "settings.fields.bundlesPerSquare", money: false, min: 0, max: 20, step: 1 },
  { path: "shingleBundleCents", group: "shingle", labelKey: "settings.fields.shingleBundle", money: true, min: 0, max: 1_000_000, step: 0.01 },
  { path: "underlaymentSqFtPerRoll", group: "shingle", labelKey: "settings.fields.underlaymentCoverage", money: false, min: 0, max: 1_000_000, step: 1, positive: true },
  { path: "underlaymentRollCents", group: "shingle", labelKey: "settings.fields.underlaymentRoll", money: true, min: 0, max: 1_000_000, step: 0.01 },
  { path: "iceWaterSqFtPerRoll", group: "shingle", labelKey: "settings.fields.iceWaterCoverage", money: false, min: 0, max: 1_000_000, step: 1, positive: true },
  { path: "iceWaterWidthFt", group: "shingle", labelKey: "settings.fields.iceWaterWidth", money: false, min: 0, max: 40, step: 0.5 },
  { path: "iceWaterRollCents", group: "shingle", labelKey: "settings.fields.iceWaterRoll", money: true, min: 0, max: 1_000_000, step: 0.01 },
  { path: "starterLfPerBundle", group: "shingle", labelKey: "settings.fields.starterCoverage", money: false, min: 0, max: 1_000_000, step: 1, positive: true },
  { path: "starterBundleCents", group: "shingle", labelKey: "settings.fields.starterBundle", money: true, min: 0, max: 1_000_000, step: 0.01 },
  { path: "ridgeCapLfPerBundle", group: "shingle", labelKey: "settings.fields.ridgeCoverage", money: false, min: 0, max: 1_000_000, step: 1, positive: true },
  { path: "ridgeCapBundleCents", group: "shingle", labelKey: "settings.fields.ridgeBundle", money: true, min: 0, max: 1_000_000, step: 0.01 },
  { path: "nailBoxesPerSquare", group: "shingle", labelKey: "settings.fields.nailBoxes", money: false, min: 0, max: 20, step: 0.1 },
  { path: "nailBoxCents", group: "shingle", labelKey: "settings.fields.nailBox", money: true, min: 0, max: 1_000_000, step: 0.01 },
  { path: "elastomerSqFtPerRoll", group: "elastomer", labelKey: "settings.fields.elastomerCoverage", money: false, min: 0, max: 1_000_000, step: 1, positive: true },
  { path: "elastomerBaseRollCents", group: "elastomer", labelKey: "settings.fields.elastomerBase", money: true, min: 0, max: 1_000_000, step: 0.01 },
  { path: "elastomerCapRollCents", group: "elastomer", labelKey: "settings.fields.elastomerCap", money: true, min: 0, max: 1_000_000, step: 0.01 },
  { path: "squaresPerPrimerPail", group: "elastomer", labelKey: "settings.fields.primerCoverage", money: false, min: 0, max: 1000, step: 0.5, positive: true },
  { path: "primerPailCents", group: "elastomer", labelKey: "settings.fields.primerPail", money: true, min: 0, max: 1_000_000, step: 0.01 },
  { path: "tpoSqFtPerRoll", group: "tpo", labelKey: "settings.fields.tpoCoverage", money: false, min: 0, max: 1_000_000, step: 1, positive: true },
  { path: "tpoRollCents", group: "tpo", labelKey: "settings.fields.tpoRoll", money: true, min: 0, max: 1_000_000, step: 0.01 },
  { path: "coverBoardSqFtPerSheet", group: "tpo", labelKey: "settings.fields.coverCoverage", money: false, min: 0, max: 1_000_000, step: 1, positive: true },
  { path: "coverBoardSheetCents", group: "tpo", labelKey: "settings.fields.coverSheet", money: true, min: 0, max: 1_000_000, step: 0.01 },
  { path: "metalPanelPerSquareCents", group: "metal", labelKey: "settings.fields.metalSquare", money: true, min: 0, max: 1_000_000, step: 0.01 },
  { path: "metalScrewBoxesPerSquare", group: "metal", labelKey: "settings.fields.screwBoxes", money: false, min: 0, max: 20, step: 0.1 },
  { path: "metalScrewBoxCents", group: "metal", labelKey: "settings.fields.screwBox", money: true, min: 0, max: 1_000_000, step: 0.01 },
  { path: "squaresPerClosureBox", group: "metal", labelKey: "settings.fields.closureCoverage", money: false, min: 0, max: 1000, step: 0.5, positive: true },
  { path: "closureBoxCents", group: "metal", labelKey: "settings.fields.closureBox", money: true, min: 0, max: 1_000_000, step: 0.01 },
  { path: "dripEdgeFtPerPiece", group: "accessories", labelKey: "settings.fields.dripCoverage", money: false, min: 0, max: 1000, step: 1, positive: true },
  { path: "dripEdgePieceCents", group: "accessories", labelKey: "settings.fields.dripPiece", money: true, min: 0, max: 1_000_000, step: 0.01 },
  { path: "ventCents", group: "accessories", labelKey: "settings.fields.vent", money: true, min: 0, max: 1_000_000, step: 0.01 },
  { path: "chimneyFlashingCents", group: "accessories", labelKey: "settings.fields.chimney", money: true, min: 0, max: 1_000_000, step: 0.01 },
  { path: "skylightFlashingCents", group: "accessories", labelKey: "settings.fields.skylight", money: true, min: 0, max: 1_000_000, step: 0.01 },
  { path: "ridgeVentPerFootCents", group: "accessories", labelKey: "settings.fields.ridgeVent", money: true, min: 0, max: 1_000_000, step: 0.01 },
  { path: "fastenerBoxesPerSquare", group: "accessories", labelKey: "settings.fields.fastenerBoxes", money: false, min: 0, max: 20, step: 0.1 },
  { path: "fastenerBoxCents", group: "accessories", labelKey: "settings.fields.fastenerBox", money: true, min: 0, max: 1_000_000, step: 0.01 },
  { path: "containerCents", group: "fees", labelKey: "settings.fields.container", money: true, min: 0, max: 1_000_000, step: 0.01 },
  { path: "disposalPerSquarePerLayerCents", group: "fees", labelKey: "settings.fields.disposal", money: true, min: 0, max: 1_000_000, step: 0.01 },
  { path: "travelCents", group: "fees", labelKey: "settings.fields.travel", money: true, min: 0, max: 1_000_000, step: 0.01 },
  { path: "permitCents", group: "fees", labelKey: "settings.fields.permit", money: true, min: 0, max: 1_000_000, step: 0.01 },
];

export function pricingFieldValue(pricing: PricingSettings, field: PricingField): string {
  const stored = readPricingPath(pricing, field.path);
  const shown = field.money ? stored / 100 : stored;

  if (field.money) return shown.toFixed(2);
  if (Number.isInteger(shown)) return String(shown);
  return String(shown);
}

export function pricingFromForm(formData: FormData): PricingSettings | null {
  const next = structuredClone(defaultPricing);

  for (const field of pricingFields) {
    const parsed = parseDecimal(String(formData.get(`pricing.${field.path}`) ?? ""));

    if (parsed == null || parsed < field.min || parsed > field.max) return null;
    if (field.positive && !(parsed > 0)) return null;

    writePricingPath(next, field.path, field.money ? Math.round(parsed * 100) : parsed);
  }

  return next;
}
