"use client";

import { useEffect, useRef } from "react";
import type { Map as MapLibreMap, Marker } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { ICoordinates } from "@/client/lib/types";

/** OpenFreeMap: OpenStreetMap data, free, no key. Override with NEXT_PUBLIC_MAP_STYLE_URL (a MapLibre style URL). */
const STYLE_URL = process.env.NEXT_PUBLIC_MAP_STYLE_URL || "https://tiles.openfreemap.org/styles/liberty";
/** Roughly the middle of Vietnam, zoomed to show the whole country. */
const COUNTRY_VIEW = { center: [106.0, 16.0] as [number, number], zoom: 4.5 };
const PIN_ZOOM = 16;

/** A map with one pin: click or drag to place it. */
export function LocationMap({ value, onChange, label }: { value: ICoordinates | null; onChange: (value: ICoordinates) => void; label: string }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markerRef = useRef<Marker | null>(null);
  const placeRef = useRef<(at: ICoordinates) => void>(() => {});
  // Latest props, readable from the one-time map setup.
  const valueRef = useRef(value);
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  // Create the map once. MapLibre needs `window`, so it loads here, client-side only.
  useEffect(() => {
    let cancelled = false;
    void import("maplibre-gl").then((maplibregl) => {
      if (cancelled || !hostRef.current || mapRef.current) return;
      // The bundler doesn't serve MapLibre's worker beside its chunk; `npm run map:worker` copies it to public/.
      maplibregl.setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");
      const initial = valueRef.current;
      const map = new maplibregl.Map({
        container: hostRef.current,
        style: STYLE_URL,
        ...(initial ? { center: [initial.lng, initial.lat], zoom: PIN_ZOOM } : COUNTRY_VIEW),
        // Page scrolling passes over the map; ctrl/⌘ + scroll (or two fingers) zooms it.
        cooperativeGestures: true,
      });
      map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-left");
      placeRef.current = (at) => {
        if (markerRef.current) return void markerRef.current.setLngLat([at.lng, at.lat]);
        const marker = new maplibregl.Marker({ draggable: true }).setLngLat([at.lng, at.lat]).addTo(map);
        marker.on("dragend", () => {
          const { lat, lng } = marker.getLngLat();
          onChangeRef.current({ lat, lng });
        });
        markerRef.current = marker;
      };
      map.on("click", ({ lngLat: { lat, lng } }) => {
        placeRef.current({ lat, lng });
        onChangeRef.current({ lat, lng });
      });
      mapRef.current = map;
      if (valueRef.current) placeRef.current(valueRef.current);
    });
    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, []);

  // Follow value changes made outside the map (found address, "my location", "remove pin").
  useEffect(() => {
    valueRef.current = value;
    const map = mapRef.current;
    if (!map) return;
    if (!value) {
      markerRef.current?.remove();
      markerRef.current = null;
      return;
    }
    const current = markerRef.current?.getLngLat();
    if (current && Math.abs(current.lat - value.lat) < 1e-4 && Math.abs(current.lng - value.lng) < 1e-4) return;
    placeRef.current(value);
    map.jumpTo({ center: [value.lng, value.lat], zoom: Math.max(map.getZoom(), PIN_ZOOM) });
  }, [value]);

  return <div ref={hostRef} role="application" aria-label={label} style={{ width: "100%", aspectRatio: "16 / 9", borderRadius: 12, overflow: "hidden" }} />;
}
