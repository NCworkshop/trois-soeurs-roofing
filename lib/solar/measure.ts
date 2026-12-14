import { parseBuildingInsights, type SolarBuilding } from "./parse";

export type MeasureFailure = "noKey" | "noCoverage" | "denied" | "apiError";

export type MeasureResult = {
  latitude: number | null;
  longitude: number | null;
  failure: MeasureFailure | null;
  building: SolarBuilding | null;
};

type FetchResponse = {
  ok: boolean;
  status: number;
  json: () => Promise<unknown>;
};

export type FetchLike = (input: string, init?: { signal?: AbortSignal }) => Promise<FetchResponse>;

function usableCoordinate(latitude: number | null, longitude: number | null): boolean {
  return (
    latitude != null &&
    longitude != null &&
    Math.abs(latitude) <= 90 &&
    Math.abs(longitude) <= 180
  );
}

async function geocode(address: string, apiKey: string, fetchImpl: FetchLike): Promise<{ latitude: number; longitude: number } | null> {
  const url = new URL("https://maps.googleapis.com/maps/api/geocode/json");
  url.searchParams.set("address", address);
  url.searchParams.set("region", "ca");
  url.searchParams.set("key", apiKey);

  const response = await fetchImpl(url.toString(), { signal: AbortSignal.timeout(10_000) });

  if (!response.ok) {
    return null;
  }

  const body = (await response.json()) as { status?: string; results?: Array<{ geometry?: { location?: { lat?: number; lng?: number } } }> };

  if (body.status !== "OK") {
    return null;
  }

  const location = body.results?.[0]?.geometry?.location;
  const latitude = location?.lat;
  const longitude = location?.lng;

  if (typeof latitude !== "number" || typeof longitude !== "number" || !usableCoordinate(latitude, longitude)) {
    return null;
  }

  return { latitude, longitude };
}

/**
 * Geocode when the address has no coordinates, then call
 * buildingInsights:findClosest. The key stays in the server-side URL.
 */
export async function measureRoof(options: {
  address: string;
  latitude: number | null;
  longitude: number | null;
  apiKey: string | null;
  fetchImpl?: FetchLike;
}): Promise<MeasureResult> {
  const fetchImpl = options.fetchImpl ?? fetch;
  let latitude = usableCoordinate(options.latitude, options.longitude) ? options.latitude : null;
  let longitude = latitude == null ? null : options.longitude;
  const apiKey = options.apiKey?.trim() || null;

  if (!apiKey) {
    return { latitude, longitude, failure: "noKey", building: null };
  }

  try {
    if (latitude == null || longitude == null) {
      const located = await geocode(options.address, apiKey, fetchImpl);

      if (!located) {
        return { latitude: null, longitude: null, failure: "apiError", building: null };
      }

      latitude = located.latitude;
      longitude = located.longitude;
    }

    const url = new URL("https://solar.googleapis.com/v1/buildingInsights:findClosest");
    url.searchParams.set("location.latitude", String(latitude));
    url.searchParams.set("location.longitude", String(longitude));
    url.searchParams.set("requiredQuality", "LOW");
    url.searchParams.set("key", apiKey);

    const response = await fetchImpl(url.toString(), { signal: AbortSignal.timeout(10_000) });

    if (response.status === 404) {
      return { latitude, longitude, failure: "noCoverage", building: null };
    }

    if (response.status === 403) {
      return { latitude, longitude, failure: "denied", building: null };
    }

    if (!response.ok) {
      return { latitude, longitude, failure: "apiError", building: null };
    }

    const building = parseBuildingInsights(await response.json());

    if (!building) {
      return { latitude, longitude, failure: "apiError", building: null };
    }

    return {
      latitude: building.latitude ?? latitude,
      longitude: building.longitude ?? longitude,
      failure: null,
      building: {
        ...building,
        latitude: building.latitude ?? latitude,
        longitude: building.longitude ?? longitude,
      },
    };
  } catch {
    return { latitude, longitude, failure: "apiError", building: null };
  }
}
