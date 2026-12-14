"use client";

import { useEffect, useRef, useState } from "react";
import type { CircleMarker, Map as LeafletMap, Polygon } from "leaflet";
import "leaflet/dist/leaflet.css";

export function RoofTrace({
  latitude,
  longitude,
  ring,
  onRing,
}: {
  latitude: number;
  longitude: number;
  ring: Array<[number, number]>;
  onRing: (ring: Array<[number, number]>) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const ringRef = useRef(ring);
  const onRingRef = useRef(onRing);
  const layers = useRef<{ markers: CircleMarker[]; polygon: Polygon | null }>({ markers: [], polygon: null });
  const [ready, setReady] = useState(false);

  ringRef.current = ring;
  onRingRef.current = onRing;

  useEffect(() => {
    const node = host.current;

    if (!node) return;

    let cancelled = false;

    void (async () => {
      const L = (await import("leaflet")).default;

      if (cancelled) return;

      const map = L.map(node).setView([latitude, longitude], 19);
      mapRef.current = map;
      L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", {
        attribution: '&copy; <a href="https://www.esri.com/">Esri</a>',
        maxZoom: 20,
      }).addTo(map);
      map.getContainer().style.cursor = "crosshair";
      map.on("click", (event) => {
        const current = ringRef.current;

        if (current.length >= 40) return;

        onRingRef.current([...current, [event.latlng.lng, event.latlng.lat]]);
      });

      if (cancelled) {
        map.remove();
        mapRef.current = null;
        return;
      }

      setReady(true);
    })();

    return () => {
      cancelled = true;
      setReady(false);
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, [latitude, longitude]);

  useEffect(() => {
    const map = mapRef.current;

    if (!ready || !map) return;

    let cancelled = false;

    void (async () => {
      const L = (await import("leaflet")).default;

      if (cancelled || mapRef.current !== map) return;

      layers.current.markers.forEach((marker) => marker.remove());
      layers.current.markers = [];
      layers.current.polygon?.remove();
      layers.current.polygon = null;

      for (const [lng, lat] of ring) {
        layers.current.markers.push(
          L.circleMarker([lat, lng], { radius: 5, color: "#9a3412", weight: 2, fillColor: "#9a3412", fillOpacity: 0.9 }).addTo(map),
        );
      }

      if (ring.length >= 2) {
        layers.current.polygon = L.polygon(
          ring.map(([lng, lat]) => [lat, lng]),
          { color: "#9a3412", weight: 2, fillOpacity: 0.25 },
        ).addTo(map);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [ready, ring]);

  return <div ref={host} className="h-72 w-full rounded-md border border-line" />;
}
