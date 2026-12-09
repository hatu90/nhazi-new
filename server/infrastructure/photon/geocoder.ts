import type { IGeocoder } from "@/server/modules/location/location.usecases";
import { AppError } from "@/server/shared/errors";

/** Vietnam's bounding box (west, south, east, north), to keep results local. */
const VN_BBOX = "102.1,8.2,109.5,23.4";

type Feature = {
  geometry: { coordinates: [number, number] };
  properties: Partial<Record<"name" | "housenumber" | "street" | "locality" | "district" | "city" | "county" | "state", string>>;
};

const label = ({ name, housenumber, street, locality, district, city, county, state }: Feature["properties"]) =>
  [...new Set([name, [housenumber, street].filter(Boolean).join(" "), locality, district, city ?? county, state].filter(Boolean))].join(", ");

/**
 * The public Photon geocoder (OpenStreetMap data, no key, meant for light use). Point PHOTON_URL at another instance
 * if traffic grows.
 */
export class PhotonGeocoder implements IGeocoder {
  async search(text: string) {
    const url = new URL(process.env.PHOTON_URL || "https://photon.komoot.io/api/");
    url.search = new URLSearchParams({ q: `${text}, Việt Nam`, limit: "5", bbox: VN_BBOX }).toString();
    try {
      const res = await fetch(url, { headers: { "User-Agent": "handly" }, cache: "no-store", signal: AbortSignal.timeout(8000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const { features } = (await res.json()) as { features: Feature[] };
      // GeoJSON is [lng, lat]
      return features.map(({ geometry: { coordinates: [lng, lat] }, properties }) => ({ label: label(properties) || text, lat, lng }));
    } catch (error) {
      // The searched text is someone's address: keep it out of the log.
      console.warn("Geocoder request failed", { name: (error as Error).name });
      throw new AppError(503, "GEOCODER_UNAVAILABLE", "Address lookup is unavailable, try again later");
    }
  }
}
