export type SolarSegment = {
  surfaceSqM: number;
  planSqM: number;
  pitchDegrees: number;
  azimuthDegrees: number;
};

export type SolarBuilding = {
  latitude: number | null;
  longitude: number | null;
  imageryQuality: string | null;
  imageryDate: string | null;
  segments: SolarSegment[];
  wholeSurfaceSqM: number;
  wholePlanSqM: number;
};

function finite(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function imageryDate(value: unknown): string | null {
  const dated = record(value);
  const year = finite(dated?.year);
  const month = finite(dated?.month);
  const day = finite(dated?.day);

  if (year == null || month == null || day == null) {
    return null;
  }

  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function segmentFrom(value: unknown): SolarSegment | null {
  const raw = record(value);
  const stats = record(raw?.stats);
  const pitch = finite(raw?.pitchDegrees);
  const surface = finite(stats?.areaMeters2);

  if (pitch == null || surface == null || surface <= 0) {
    return null;
  }

  return {
    surfaceSqM: surface,
    planSqM: Math.max(0, finite(stats?.groundAreaMeters2) ?? 0),
    pitchDegrees: pitch,
    azimuthDegrees: finite(raw?.azimuthDegrees) ?? 0,
  };
}

/** Read buildingInsights:findClosest. Returns null when the body has no roof area. */
export function parseBuildingInsights(body: unknown): SolarBuilding | null {
  const root = record(body);
  const potential = record(root?.solarPotential);
  const whole = record(potential?.wholeRoofStats);
  const rawSegments = Array.isArray(potential?.roofSegmentStats) ? potential.roofSegmentStats : [];
  const segments = rawSegments.map(segmentFrom).filter((segment): segment is SolarSegment => segment !== null);
  const wholeSurface = Math.max(0, finite(whole?.areaMeters2) ?? 0);
  const wholePlan = Math.max(0, finite(whole?.groundAreaMeters2) ?? 0);

  if (segments.length === 0 && wholeSurface <= 0) {
    return null;
  }

  const center = record(root?.center);
  const quality = root?.imageryQuality;

  return {
    latitude: finite(center?.latitude),
    longitude: finite(center?.longitude),
    imageryQuality: typeof quality === "string" ? quality : null,
    imageryDate: imageryDate(root?.imageryDate),
    segments,
    wholeSurfaceSqM: wholeSurface,
    wholePlanSqM: wholePlan,
  };
}
