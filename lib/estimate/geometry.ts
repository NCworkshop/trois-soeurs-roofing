/** Square feet in one square metre. */
export const SQFT_PER_M2 = 10.76391041671;

/** One roofing square (carré) is 100 square feet. */
export const SQFT_PER_SQUARE = 100;

/** Quebec GST, applied to the pre-tax amount. */
export const TPS_RATE = 0.05;

/** Quebec QST, applied to the pre-tax amount, not to the amount plus GST. */
export const TVQ_RATE = 0.09975;

export function pitchFactor(risePer12: number): number {
  const rise = Math.max(0, risePer12) / 12;
  return Math.sqrt(1 + rise * rise);
}

/** Convert a Solar pitch in degrees to a roofer's x/12, rounded to one decimal. */
export function riseFromDegrees(degrees: number): number {
  const rise = 12 * Math.tan((degrees * Math.PI) / 180);
  return Math.round(rise * 10) / 10;
}

export function sqMToSqFt(squareMeters: number): number {
  return squareMeters * SQFT_PER_M2;
}

/**
 * Rough eave, ridge and perimeter from the plan area.
 * The footprint is treated as a square of side √(plan area).
 * One or two faces: a gable (two eaves, one ridge).
 * Three or four faces: a hip (eaves all around, hips standing in for the ridge).
 * More faces: the perimeter grows by half a side per extra face.
 */
export function footprintGeometry(planSqFt: number, faces: number): {
  sideFt: number;
  eaveFt: number;
  ridgeFt: number;
  perimeterFt: number;
} {
  const sideFt = Math.sqrt(Math.max(planSqFt, 0));
  const safeFaces = Math.max(1, Math.round(faces));

  if (safeFaces <= 2) {
    return { sideFt, eaveFt: 2 * sideFt, ridgeFt: sideFt, perimeterFt: 4 * sideFt };
  }

  if (safeFaces <= 4) {
    return { sideFt, eaveFt: 4 * sideFt, ridgeFt: 2 * sideFt, perimeterFt: 4 * sideFt };
  }

  const perimeterFt = (4 + (safeFaces - 4) * 0.5) * sideFt;

  return {
    sideFt,
    eaveFt: perimeterFt,
    ridgeFt: (safeFaces / 2) * sideFt * 0.5,
    perimeterFt,
  };
}

const METRES_PER_DEGREE = 111_320;

/**
 * Plan area of a lng/lat ring, in square metres.
 * Projects the ring onto a flat plane at its centroid, then uses the shoelace formula.
 * The ring does not need to repeat its first point.
 */
export function polygonPlanAreaSqM(ring: ReadonlyArray<readonly [number, number]>): number {
  if (ring.length < 3) {
    return 0;
  }

  const latitude = ring.reduce((sum, point) => sum + point[1], 0) / ring.length;
  const longitude = ring.reduce((sum, point) => sum + point[0], 0) / ring.length;
  const metresPerLongitude = METRES_PER_DEGREE * Math.cos((latitude * Math.PI) / 180);
  const points = ring.map(([lng, lat]) => [
    (lng - longitude) * metresPerLongitude,
    (lat - latitude) * METRES_PER_DEGREE,
  ]);
  let sum = 0;

  for (let index = 0; index < points.length; index += 1) {
    const [x1, y1] = points[index]!;
    const [x2, y2] = points[(index + 1) % points.length]!;
    sum += x1 * y2 - x2 * y1;
  }

  return Math.abs(sum) / 2;
}

export function polygonPlanAreaSqFt(ring: ReadonlyArray<readonly [number, number]>): number {
  return polygonPlanAreaSqM(ring) * SQFT_PER_M2;
}
