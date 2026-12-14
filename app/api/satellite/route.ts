import { NextResponse } from "next/server";
import { sessionUserId } from "@/lib/auth";

export async function GET(request: Request) {
  const userId = await sessionUserId();

  if (!userId) {
    return new NextResponse(null, { status: 401 });
  }

  const key = process.env.GOOGLE_MAPS_API_KEY?.trim();

  if (!key) {
    return new NextResponse(null, { status: 404 });
  }

  const url = new URL(request.url);
  const latitude = Number(url.searchParams.get("lat"));
  const longitude = Number(url.searchParams.get("lng"));

  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
    return new NextResponse(null, { status: 400 });
  }

  const map = new URL("https://maps.googleapis.com/maps/api/staticmap");
  map.searchParams.set("center", `${latitude},${longitude}`);
  map.searchParams.set("zoom", "19");
  map.searchParams.set("size", "640x360");
  map.searchParams.set("scale", "2");
  map.searchParams.set("maptype", "satellite");
  map.searchParams.set("markers", `color:0x9a3412|${latitude},${longitude}`);
  map.searchParams.set("key", key);

  try {
    const response = await fetch(map, { signal: AbortSignal.timeout(10_000) });
    const type = response.headers.get("content-type") ?? "";

    if (!response.ok || !type.startsWith("image/")) {
      return new NextResponse(null, { status: 502 });
    }

    return new NextResponse(await response.arrayBuffer(), {
      headers: {
        "Content-Type": type,
        "Cache-Control": "private, max-age=86400",
      },
    });
  } catch {
    return new NextResponse(null, { status: 502 });
  }
}
