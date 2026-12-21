import { useEffect, useRef, useState } from "react";
import { Map as MapLibreMap, Marker } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { Button, useSnackbar } from "zmp-ui";
import { api } from "@/lib/api";
import { errorText, t } from "@/lib/i18n";
import { currentPosition, type Point } from "@/lib/position";

const STYLE_URL = import.meta.env.VITE_MAP_STYLE_URL || "https://tiles.openfreemap.org/styles/liberty";
const COUNTRY_VIEW = { center: [106.0, 16.0] as [number, number], zoom: 4 };
const PIN_ZOOM = 16;

/** ~1 m precision is plenty and keeps stored values short. */
const round5 = (n: number) => Math.round(n * 1e5) / 1e5;

type Props = {
  value: Point | null;
  onChange: (value: Point | null) => void;
  /** The typed address; when it changes, the pin moves there. Empty while incomplete. */
  address: string;
};

/** A map with one pin: tap or drag to place it, or take the phone's position. One finger scrolls the page; two move the map. */
export default function PinPicker({ value, onChange, address }: Props) {
  const { openSnackbar } = useSnackbar();
  const hostRef = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<MapLibreMap | null>(null);
  const [locating, setLocating] = useState(false);
  // The address it opened with: a saved pin (or its absence) must not be replaced by looking that one up.
  const openedWith = useRef(address);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const pick = ({ lat, lng }: Point) => onChangeRef.current({ lat: round5(lat), lng: round5(lng) });

  useEffect(() => {
    const instance = new MapLibreMap({
      container: hostRef.current!,
      style: STYLE_URL,
      ...COUNTRY_VIEW,
      cooperativeGestures: true,
      dragRotate: false,
      pitchWithRotate: false,
      locale: { "CooperativeGesturesHandler.MobileHelpText": t.mapTwoFingers },
    });
    instance.on("click", ({ lngLat }) => pick(lngLat));
    setMap(instance);
    return () => instance.remove();
  }, []);

  useEffect(() => {
    if (!map || !value) return;
    const marker = new Marker({ color: "#006af5", draggable: true }).setLngLat([value.lng, value.lat]).addTo(map);
    marker.on("dragend", () => pick(marker.getLngLat()));
    // Bring a pin that is off screen or seen from far away into view; otherwise leave the view alone.
    if (map.getZoom() < 12 || !map.getBounds().contains(marker.getLngLat())) map.jumpTo({ center: marker.getLngLat(), zoom: PIN_ZOOM });
    return () => void marker.remove();
  }, [map, value?.lat, value?.lng]);

  useEffect(() => {
    if (!address || address === openedWith.current) return;
    openedWith.current = "";
    let stale = false;
    // Wait for typing to settle: the geocoder is meant for light use.
    const timer = setTimeout(() => {
      // Not found or unreachable: the pin can still be placed by hand.
      api<{ items: Point[] }>(`/api/public/places?q=${encodeURIComponent(address.slice(0, 200))}`)
        .then(({ items }) => {
          if (!stale && items[0]) pick(items[0]);
        })
        .catch(() => undefined);
    }, 800);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [address]);

  const useMyPosition = async () => {
    setLocating(true);
    try {
      pick(await currentPosition());
    } catch (error) {
      openSnackbar({ text: errorText(error), type: "error" });
    } finally {
      setLocating(false);
    }
  };

  return (
    <>
      <div ref={hostRef} className="pin-map" />
      <span className="muted">{value ? `${value.lat.toFixed(5)}, ${value.lng.toFixed(5)}` : t.pinHelp}</span>
      <div className="row">
        <Button size="small" variant="secondary" loading={locating} onClick={() => void useMyPosition()}>
          {t.myPosition}
        </Button>
        {value ? (
          <Button size="small" variant="tertiary" onClick={() => onChange(null)}>
            {t.removePin}
          </Button>
        ) : null}
      </div>
    </>
  );
}
