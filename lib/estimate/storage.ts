import type { EstimateLine, EstimateSummary, Material, MeasureSource } from "./calculate";
import { MATERIALS } from "./calculate";
import { pitchFactor, riseFromDegrees, sqMToSqFt } from "./geometry";
import type { MeasureFailure } from "../solar/measure";
import type { SolarBuilding } from "../solar/parse";

export type StoredSegment = {
  surfaceSqFt: number;
  planSqFt: number;
  pitchDegrees: number;
  pitchRise: number;
  azimuthDegrees: number;
};

export type StoredMeasurement = {
  version: 1;
  source: MeasureSource;
  failure: MeasureFailure | null;
  latitude: number | null;
  longitude: number | null;
  imageryQuality: string | null;
  imageryDate: string | null;
  segments: StoredSegment[];
  planAreaSqFt: number;
  solarSurfaceSqFt: number;
  suggestedPitchRise: number;
  areaInput: number;
  areaUnit: "sqft" | "m2";
  pitchRise: number;
  faces: number;
  ring: Array<[number, number]> | null;
};

export type StoredAnswers = {
  version: 1;
  material: Material;
  tearOffLayers: number;
  storeys: number;
  pitchRise: number;
  chimneys: number;
  skylights: number;
  vents: number;
  dripEdge: boolean;
  ventilation: boolean;
  container: boolean;
  permit: boolean;
};

const FAILURES: MeasureFailure[] = ["noKey", "noCoverage", "denied", "apiError"];
const SOURCES: MeasureSource[] = ["solar", "manual", "trace"];

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function num(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function empty(failure: MeasureFailure | null, latitude: number | null, longitude: number | null): StoredMeasurement {
  return {
    version: 1,
    source: "manual",
    failure,
    latitude,
    longitude,
    imageryQuality: null,
    imageryDate: null,
    segments: [],
    planAreaSqFt: 0,
    solarSurfaceSqFt: 0,
    suggestedPitchRise: 6,
    areaInput: 0,
    areaUnit: "sqft",
    pitchRise: 6,
    faces: 2,
    ring: null,
  };
}

export function emptyMeasurement(failure: MeasureFailure | null, latitude: number | null, longitude: number | null): StoredMeasurement {
  return empty(failure, latitude, longitude);
}

export function measurementFromSolar(building: SolarBuilding, latitude: number, longitude: number): StoredMeasurement {
  const segments: StoredSegment[] = building.segments.map((segment) => ({
    surfaceSqFt: sqMToSqFt(segment.surfaceSqM),
    planSqFt: sqMToSqFt(segment.planSqM),
    pitchDegrees: segment.pitchDegrees,
    pitchRise: riseFromDegrees(segment.pitchDegrees),
    azimuthDegrees: segment.azimuthDegrees,
  }));

  if (segments.length === 0 && building.wholeSurfaceSqM > 0) {
    segments.push({
      surfaceSqFt: sqMToSqFt(building.wholeSurfaceSqM),
      planSqFt: sqMToSqFt(building.wholePlanSqM),
      pitchDegrees: 0,
      pitchRise: 0,
      azimuthDegrees: 0,
    });
  }

  const dominant = segments.reduce<StoredSegment | null>((best, segment) => {
    if (!best || segment.surfaceSqFt > best.surfaceSqFt) return segment;
    return best;
  }, null);
  const suggestedPitchRise = dominant?.pitchRise ?? 0;
  const solarSurfaceSqFt = segments.reduce((sum, segment) => sum + segment.surfaceSqFt, 0);
  let planAreaSqFt = segments.reduce((sum, segment) => sum + segment.planSqFt, 0);

  if (planAreaSqFt <= 0) {
    planAreaSqFt = solarSurfaceSqFt / pitchFactor(suggestedPitchRise);
  }

  return {
    version: 1,
    source: "solar",
    failure: null,
    latitude,
    longitude,
    imageryQuality: building.imageryQuality,
    imageryDate: building.imageryDate,
    segments,
    planAreaSqFt,
    solarSurfaceSqFt,
    suggestedPitchRise,
    areaInput: Math.round(planAreaSqFt),
    areaUnit: "sqft",
    pitchRise: suggestedPitchRise,
    faces: Math.max(1, segments.length),
    ring: null,
  };
}

function segment(value: unknown): StoredSegment | null {
  const raw = record(value);
  const surfaceSqFt = num(raw?.surfaceSqFt);
  const planSqFt = num(raw?.planSqFt);
  const pitchDegrees = num(raw?.pitchDegrees);
  const pitchRise = num(raw?.pitchRise);
  const azimuthDegrees = num(raw?.azimuthDegrees);

  if (surfaceSqFt == null || planSqFt == null || pitchDegrees == null || pitchRise == null || azimuthDegrees == null) {
    return null;
  }

  return { surfaceSqFt, planSqFt, pitchDegrees, pitchRise, azimuthDegrees };
}

function ring(value: unknown): Array<[number, number]> | null {
  if (!Array.isArray(value)) return null;

  const points: Array<[number, number]> = [];

  for (const point of value) {
    if (!Array.isArray(point) || point.length < 2) return null;
    const longitude = point[0];
    const latitude = point[1];

    if (typeof longitude !== "number" || typeof latitude !== "number") return null;
    points.push([longitude, latitude]);
  }

  return points.length >= 3 ? points : null;
}

export function readMeasurement(raw: string | null | undefined): StoredMeasurement {
  if (!raw?.trim()) return empty(null, null, null);

  try {
    const parsed = record(JSON.parse(raw));

    if (!parsed) return empty(null, null, null);

    const failure = FAILURES.find((item) => item === parsed.failure) ?? null;
    const source = SOURCES.find((item) => item === parsed.source) ?? "manual";
    const segments = Array.isArray(parsed.segments) ? parsed.segments.map(segment).filter((item): item is StoredSegment => item !== null) : [];
    const latitude = num(parsed.latitude);
    const longitude = num(parsed.longitude);

    return {
      version: 1,
      source,
      failure,
      latitude,
      longitude,
      imageryQuality: typeof parsed.imageryQuality === "string" ? parsed.imageryQuality : null,
      imageryDate: typeof parsed.imageryDate === "string" ? parsed.imageryDate : null,
      segments,
      planAreaSqFt: Math.max(0, num(parsed.planAreaSqFt) ?? 0),
      solarSurfaceSqFt: Math.max(0, num(parsed.solarSurfaceSqFt) ?? 0),
      suggestedPitchRise: num(parsed.suggestedPitchRise) ?? 6,
      areaInput: Math.max(0, num(parsed.areaInput) ?? 0),
      areaUnit: parsed.areaUnit === "m2" ? "m2" : "sqft",
      pitchRise: num(parsed.pitchRise) ?? 6,
      faces: Math.min(40, Math.max(1, Math.round(num(parsed.faces) ?? 2))),
      ring: ring(parsed.ring),
    };
  } catch {
    return empty(null, null, null);
  }
}

export function readAnswers(raw: string | null | undefined): StoredAnswers | null {
  if (!raw?.trim()) return null;

  try {
    const parsed = record(JSON.parse(raw));
    const material = MATERIALS.find((item) => item === parsed?.material);

    if (!parsed || !material) return null;

    const storeys = num(parsed.storeys);

    return {
      version: 1,
      material,
      tearOffLayers: Math.min(6, Math.max(0, Math.round(num(parsed.tearOffLayers) ?? 0))),
      storeys: storeys === 2 || storeys === 3 ? storeys : 1,
      pitchRise: num(parsed.pitchRise) ?? 6,
      chimneys: Math.min(50, Math.max(0, Math.round(num(parsed.chimneys) ?? 0))),
      skylights: Math.min(50, Math.max(0, Math.round(num(parsed.skylights) ?? 0))),
      vents: Math.min(50, Math.max(0, Math.round(num(parsed.vents) ?? 0))),
      dripEdge: parsed.dripEdge === true,
      ventilation: parsed.ventilation === true,
      container: parsed.container === true,
      permit: parsed.permit === true,
    };
  } catch {
    return null;
  }
}

export function readLines(raw: string | null | undefined): EstimateLine[] {
  if (!raw?.trim()) return [];

  try {
    const parsed = JSON.parse(raw) as unknown;

    if (!Array.isArray(parsed)) return [];

    return parsed.flatMap((item) => {
      const entry = record(item);
      const quantity = num(entry?.quantity);
      const unitPriceCents = num(entry?.unitPriceCents);
      const amountCents = num(entry?.amountCents);

      if (!entry || typeof entry.code !== "string" || quantity == null || unitPriceCents == null || amountCents == null) {
        return [];
      }

      return [{ code: entry.code, quantity, unitPriceCents, amountCents }];
    });
  } catch {
    return [];
  }
}

export function readSummary(raw: string | null | undefined): EstimateSummary | null {
  if (!raw?.trim()) return null;

  try {
    const parsed = record(JSON.parse(raw));
    const complexity = parsed?.complexity;

    if (!parsed || (complexity !== "simple" && complexity !== "moderate" && complexity !== "complex")) {
      return null;
    }

    const required = [
      "planAreaSqFt",
      "surfaceAreaSqFt",
      "pitchFactor",
      "squares",
      "wastePercent",
      "squaresWithWaste",
      "installHours",
      "tearOffHours",
      "labourHours",
      "crewSize",
      "hoursPerDay",
      "days",
    ] as const;
    const values = {} as Record<(typeof required)[number], number>;

    for (const key of required) {
      const value = num(parsed[key]);

      if (value == null) return null;
      values[key] = value;
    }

    return { ...values, complexity };
  } catch {
    return null;
  }
}
