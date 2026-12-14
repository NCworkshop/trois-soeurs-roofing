import {
  footprintGeometry,
  pitchFactor,
  SQFT_PER_SQUARE,
  TPS_RATE,
  TVQ_RATE,
} from "./geometry";
import { type PricingSettings } from "./pricing";

export const MATERIALS = ["shingle", "elastomer", "tpo", "metal"] as const;
export type Material = (typeof MATERIALS)[number];
export type MeasureSource = "solar" | "manual" | "trace";
export type Complexity = "simple" | "moderate" | "complex";

export type EstimateLine = {
  code: string;
  quantity: number;
  unitPriceCents: number;
  amountCents: number;
};

export type EstimateInput = {
  source: MeasureSource;
  /** Horizontal footprint, in square feet. */
  planAreaSqFt: number;
  /**
   * Sum of Solar segment surface areas, in square feet.
   * Zero when the roofer typed or traced a plan area.
   */
  solarSurfaceSqFt: number;
  /** Pitch (x/12) that the Solar surface was measured at. */
  suggestedPitchRise: number;
  pitchRise: number;
  faces: number;
  material: Material;
  tearOffLayers: number;
  storeys: number;
  chimneys: number;
  skylights: number;
  vents: number;
  dripEdge: boolean;
  ventilation: boolean;
  container: boolean;
  permit: boolean;
};

export type EstimateSummary = {
  planAreaSqFt: number;
  surfaceAreaSqFt: number;
  pitchFactor: number;
  squares: number;
  wastePercent: number;
  squaresWithWaste: number;
  complexity: Complexity;
  installHours: number;
  tearOffHours: number;
  labourHours: number;
  crewSize: number;
  hoursPerDay: number;
  days: number;
};

export type PricedEstimate = {
  lines: EstimateLine[];
  directCents: number;
  marginPercent: number;
  marginCents: number;
  pretaxCents: number;
  tpsCents: number;
  tvqCents: number;
  totalCents: number;
};

export type EstimateResult = PricedEstimate & {
  summary: EstimateSummary;
};

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function roofComplexity(faces: number, pitchRise: number, penetrations: number): Complexity {
  let score = 0;

  if (faces >= 7) score += 2;
  else if (faces >= 4) score += 1;

  if (pitchRise >= 9) score += 2;
  else if (pitchRise >= 6) score += 1;

  if (penetrations >= 6) score += 2;
  else if (penetrations >= 3) score += 1;

  if (score >= 3) return "complex";
  if (score >= 1) return "moderate";
  return "simple";
}

export function pitchMultiplier(rise: number, pricing: PricingSettings): number {
  if (rise <= 4) return pricing.pitchMultipliers.upTo4;
  if (rise <= 7) return pricing.pitchMultipliers.upTo7;
  if (rise <= 9) return pricing.pitchMultipliers.upTo9;
  if (rise <= 12) return pricing.pitchMultipliers.upTo12;
  return pricing.pitchMultipliers.above;
}

export function storeyMultiplier(storeys: number, pricing: PricingSettings): number {
  if (storeys <= 1) return pricing.storeyMultipliers.one;
  if (storeys === 2) return pricing.storeyMultipliers.two;
  return pricing.storeyMultipliers.threePlus;
}

/** Crew days, rounded up to the next half day. */
export function crewDays(hours: number, crewSize: number, hoursPerDay: number): number {
  const perDay = Math.max(crewSize, 1) * Math.max(hoursPerDay, 0.5);

  if (hours <= 0) {
    return 0;
  }

  return Math.ceil((hours / perDay) * 2) / 2;
}

export function resolveAreas(input: Pick<EstimateInput, "planAreaSqFt" | "solarSurfaceSqFt" | "suggestedPitchRise" | "pitchRise">): {
  planAreaSqFt: number;
  surfaceAreaSqFt: number;
  pitchFactor: number;
} {
  const factor = pitchFactor(input.pitchRise);
  let plan = Math.max(0, input.planAreaSqFt);
  const solarSurface = Math.max(0, input.solarSurfaceSqFt);

  if (plan <= 0 && solarSurface > 0) {
    plan = solarSurface / pitchFactor(input.suggestedPitchRise || input.pitchRise);
  }

  const pitchChanged = Math.abs(input.pitchRise - input.suggestedPitchRise) > 0.05;

  if (solarSurface > 0 && !pitchChanged) {
    return {
      planAreaSqFt: plan,
      surfaceAreaSqFt: solarSurface,
      pitchFactor: plan > 0 ? solarSurface / plan : factor,
    };
  }

  return {
    planAreaSqFt: plan,
    surfaceAreaSqFt: plan * factor,
    pitchFactor: factor,
  };
}

function assertInput(input: EstimateInput): void {
  if (!(input.planAreaSqFt > 0) && !(input.solarSurfaceSqFt > 0)) {
    throw new Error("La superficie doit être positive.");
  }

  if (!MATERIALS.includes(input.material)) {
    throw new Error("Revêtement inconnu.");
  }

  if (input.pitchRise < 0 || input.pitchRise > 24) {
    throw new Error("Pente hors plage.");
  }

  if (input.faces < 1 || input.faces > 40) {
    throw new Error("Nombre de versants hors plage.");
  }

  if (input.tearOffLayers < 0 || input.tearOffLayers > 6) {
    throw new Error("Couches hors plage.");
  }

  if (input.storeys < 1 || input.storeys > 3) {
    throw new Error("Étages hors plage.");
  }

  for (const count of [input.chimneys, input.skylights, input.vents]) {
    if (count < 0 || count > 50 || !Number.isInteger(count)) {
      throw new Error("Quantité hors plage.");
    }
  }
}

function coverage(value: number): number {
  if (!(value > 0)) {
    throw new Error("Une couverture de matériau est à zéro.");
  }

  return value;
}

function line(code: string, quantity: number, unitPriceCents: number, whole: boolean): EstimateLine | null {
  const qty = whole ? Math.ceil(quantity - 1e-9) : round2(quantity);

  if (!(qty > 0) || !(unitPriceCents >= 0)) {
    return null;
  }

  return {
    code,
    quantity: qty,
    unitPriceCents: Math.round(unitPriceCents),
    amountCents: Math.round(qty * unitPriceCents),
  };
}

export function priceLines(lines: EstimateLine[], marginPercent: number): PricedEstimate {
  const normalized = lines.map((entry) => {
    const quantity = Math.max(0, entry.quantity);
    const unitPriceCents = Math.max(0, Math.round(entry.unitPriceCents));

    return {
      code: entry.code,
      quantity,
      unitPriceCents,
      amountCents: Math.round(quantity * unitPriceCents),
    };
  });
  const directCents = normalized.reduce((sum, entry) => sum + entry.amountCents, 0);
  const margin = Math.min(100, Math.max(0, marginPercent));
  const marginCents = Math.round((directCents * margin) / 100);
  const pretaxCents = directCents + marginCents;
  const tpsCents = Math.round(pretaxCents * TPS_RATE);
  const tvqCents = Math.round(pretaxCents * TVQ_RATE);

  return {
    lines: normalized,
    directCents,
    marginPercent: margin,
    marginCents,
    pretaxCents,
    tpsCents,
    tvqCents,
    totalCents: pretaxCents + tpsCents + tvqCents,
  };
}

function materialLines(
  input: EstimateInput,
  pricing: PricingSettings,
  squaresWithWaste: number,
  planAreaSqFt: number,
): EstimateLine[] {
  const lines: EstimateLine[] = [];
  const add = (entry: EstimateLine | null) => {
    if (entry) lines.push(entry);
  };
  const pricedSqFt = squaresWithWaste * SQFT_PER_SQUARE;
  const geo = footprintGeometry(planAreaSqFt, input.faces);

  if (input.material === "shingle") {
    add(line("shingles", squaresWithWaste * pricing.bundlesPerSquare, pricing.shingleBundleCents, true));
    add(line("underlayment", pricedSqFt / coverage(pricing.underlaymentSqFtPerRoll), pricing.underlaymentRollCents, true));
    add(
      line(
        "iceWater",
        (geo.eaveFt * pricing.iceWaterWidthFt) / coverage(pricing.iceWaterSqFtPerRoll),
        pricing.iceWaterRollCents,
        true,
      ),
    );
    add(line("starter", geo.perimeterFt / coverage(pricing.starterLfPerBundle), pricing.starterBundleCents, true));
    add(line("ridgeCap", geo.ridgeFt / coverage(pricing.ridgeCapLfPerBundle), pricing.ridgeCapBundleCents, true));
    add(line("nails", squaresWithWaste * pricing.nailBoxesPerSquare, pricing.nailBoxCents, true));
  } else if (input.material === "elastomer") {
    const rolls = pricedSqFt / coverage(pricing.elastomerSqFtPerRoll);
    add(line("elastomerBase", rolls, pricing.elastomerBaseRollCents, true));
    add(line("elastomerCap", rolls, pricing.elastomerCapRollCents, true));
    add(line("primer", squaresWithWaste / coverage(pricing.squaresPerPrimerPail), pricing.primerPailCents, true));
    add(line("fasteners", squaresWithWaste * pricing.fastenerBoxesPerSquare, pricing.fastenerBoxCents, true));
  } else if (input.material === "tpo") {
    add(line("tpo", pricedSqFt / coverage(pricing.tpoSqFtPerRoll), pricing.tpoRollCents, true));
    add(line("coverBoard", pricedSqFt / coverage(pricing.coverBoardSqFtPerSheet), pricing.coverBoardSheetCents, true));
    add(line("fasteners", squaresWithWaste * pricing.fastenerBoxesPerSquare, pricing.fastenerBoxCents, true));
  } else {
    add(line("metalPanels", squaresWithWaste, pricing.metalPanelPerSquareCents, false));
    add(line("underlayment", pricedSqFt / coverage(pricing.underlaymentSqFtPerRoll), pricing.underlaymentRollCents, true));
    add(line("screws", squaresWithWaste * pricing.metalScrewBoxesPerSquare, pricing.metalScrewBoxCents, true));
    add(line("ridgeCap", geo.ridgeFt / coverage(pricing.ridgeCapLfPerBundle), pricing.ridgeCapBundleCents, true));
    add(line("closures", squaresWithWaste / coverage(pricing.squaresPerClosureBox), pricing.closureBoxCents, true));
  }

  if (input.dripEdge) {
    add(line("dripEdge", geo.perimeterFt / coverage(pricing.dripEdgeFtPerPiece), pricing.dripEdgePieceCents, true));
  }

  if (input.ventilation && (input.material === "shingle" || input.material === "metal")) {
    add(line("ridgeVent", geo.ridgeFt, pricing.ridgeVentPerFootCents, false));
  }

  add(line("vents", input.vents, pricing.ventCents, true));
  add(line("chimneys", input.chimneys, pricing.chimneyFlashingCents, true));
  add(line("skylights", input.skylights, pricing.skylightFlashingCents, true));

  return lines;
}

/**
 * Build an itemized soumission.
 *
 * Surface = plan area × √(1 + (rise/12)²), unless Solar already supplied a
 * pitch-adjusted surface and the roofer kept that pitch.
 * Squares = surface / 100. Waste applies to materials only.
 * Labour hours = squares × hours/square × pitch multiplier × storey multiplier,
 * plus the same shape of hours for each torn-off layer.
 * Days = labour hours / (crew × hours per day), rounded up to a half day.
 * Margin is a percent of the direct cost, added on top.
 * TPS is 5% of the pre-tax total. TVQ is 9.975% of the pre-tax total.
 */
export function calculateEstimate(input: EstimateInput, pricing: PricingSettings): EstimateResult {
  assertInput(input);

  const areas = resolveAreas(input);
  const penetrations = input.chimneys + input.skylights + input.vents;
  const complexity = roofComplexity(input.faces, input.pitchRise, penetrations);
  const wastePercent = pricing.wastePercent[complexity];
  const squares = areas.surfaceAreaSqFt / SQFT_PER_SQUARE;
  const squaresWithWaste = squares * (1 + wastePercent / 100);
  const pitchM = pitchMultiplier(input.pitchRise, pricing);
  const storeyM = storeyMultiplier(input.storeys, pricing);
  const hoursPerSquare = pricing.hoursPerSquare[input.material];
  const installHours = round2(squares * hoursPerSquare * pitchM * storeyM);
  const tearOffHours = round2(squares * pricing.tearOffHoursPerSquarePerLayer * input.tearOffLayers * pitchM * storeyM);
  const labourHours = round2(installHours + tearOffHours);
  const lines = materialLines(input, pricing, squaresWithWaste, areas.planAreaSqFt);

  const install = line("install", installHours, pricing.hourlyRateCents, false);
  const tearoff = line("tearoff", tearOffHours, pricing.hourlyRateCents, false);

  if (install) lines.push(install);
  if (tearoff) lines.push(tearoff);
  if (input.container) {
    const container = line("container", 1, pricing.containerCents, true);
    if (container) lines.push(container);
  }
  if (input.tearOffLayers > 0) {
    const disposal = line("disposal", squares * input.tearOffLayers, pricing.disposalPerSquarePerLayerCents, false);
    if (disposal) lines.push(disposal);
  }

  const travel = line("travel", 1, pricing.travelCents, true);
  if (travel) lines.push(travel);

  if (input.permit) {
    const permit = line("permit", 1, pricing.permitCents, true);
    if (permit) lines.push(permit);
  }

  const priced = priceLines(lines, pricing.marginPercent);

  return {
    ...priced,
    summary: {
      planAreaSqFt: areas.planAreaSqFt,
      surfaceAreaSqFt: areas.surfaceAreaSqFt,
      pitchFactor: areas.pitchFactor,
      squares,
      wastePercent,
      squaresWithWaste,
      complexity,
      installHours,
      tearOffHours,
      labourHours,
      crewSize: pricing.crewSize,
      hoursPerDay: pricing.hoursPerDay,
      days: crewDays(labourHours, pricing.crewSize, pricing.hoursPerDay),
    },
  };
}

export function daysFromLines(lines: EstimateLine[], summary: EstimateSummary): number {
  const hours = lines
    .filter((entry) => entry.code === "install" || entry.code === "tearoff")
    .reduce((sum, entry) => sum + entry.quantity, 0);

  return crewDays(hours, summary.crewSize, summary.hoursPerDay);
}
