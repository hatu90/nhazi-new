import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { LngLatBounds, Map as MapLibreMap, Marker } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { api } from "@/lib/api";
import { t } from "@/lib/i18n";
import type { Point } from "@/lib/position";
import type { Paginated, PublicPropertyCard } from "@/lib/types";
import { PropertyCard } from "@/components/property-card";
import { Query } from "@/components/ui";

/** OpenFreeMap, as on the web: OpenStreetMap data, free, no key. */
const STYLE_URL = import.meta.env.VITE_MAP_STYLE_URL || "https://tiles.openfreemap.org/styles/liberty";
/** Roughly the middle of Vietnam, zoomed to show the whole country. */
const COUNTRY_VIEW = { center: [106.0, 16.0] as [number, number], zoom: 4 };
/** The most the API returns at once. */
const LIMIT = 100;

type Props = { path: string; near: Point | null; empty: string; onOpen: (id: string) => void };

export default function PropertyMap({ path, ...props }: Props) {
  const query = useQuery({
    queryKey: [path, "map"],
    queryFn: () => api<Paginated<PublicPropertyCard>>(`${path}${path.includes("?") ? "&" : "?"}page=1&pageSize=${LIMIT}`),
  });
  return (
    <Query query={query}>{(data) => <Pins data={data} {...props} />}</Query>
  );
}

function Pins({ data, near, empty, onOpen }: Omit<Props, "path"> & { data: Paginated<PublicPropertyCard> }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<MapLibreMap | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const pinned = data.items.filter((item) => item.latitude !== null && item.longitude !== null);
  const selected = pinned.find((item) => item.id === selectedId);

  useEffect(() => {
    const instance = new MapLibreMap({ container: hostRef.current!, style: STYLE_URL, ...COUNTRY_VIEW, dragRotate: false, pitchWithRotate: false });
    instance.touchZoomRotate.disableRotation();
    // Marker taps reach the map as well; only a tap on the bare map closes the card.
    instance.on("click", (event) => {
      if (event.originalEvent.target === instance.getCanvas()) setSelectedId(null);
    });
    setMap(instance);
    return () => instance.remove();
  }, []);

  // Pin the results and bring them all into view.
  useEffect(() => {
    if (!map) return;
    const bounds = new LngLatBounds();
    const markers = data.items.flatMap((item) => {
      if (item.latitude === null || item.longitude === null) return [];
      const marker = new Marker({ color: "#006af5" }).setLngLat([item.longitude, item.latitude]).addTo(map);
      marker.getElement().addEventListener("click", () => setSelectedId(item.id));
      bounds.extend(marker.getLngLat());
      return [marker];
    });
    if (near) {
      markers.push(new Marker({ color: "#c62828", scale: 0.8 }).setLngLat([near.lng, near.lat]).addTo(map));
      bounds.extend([near.lng, near.lat]);
    }
    if (!bounds.isEmpty()) map.fitBounds(bounds, { padding: 48, maxZoom: 15, animate: false });
    return () => markers.forEach((marker) => marker.remove());
  }, [map, data, near?.lat, near?.lng]);

  const note = !data.items.length ? empty : !pinned.length ? t.mapNoPins : pinned.length < data.total ? `${t.mapShown}: ${pinned.length}/${data.total}` : null;

  return (
    <div className="map-box">
      <div ref={hostRef} className="map-canvas" />
      {note ? <div className="map-note">{note}</div> : null}
      {selected ? (
        <div className="map-card">
          <PropertyCard property={selected} onClick={() => onOpen(selected.id)} />
        </div>
      ) : null}
    </div>
  );
}
