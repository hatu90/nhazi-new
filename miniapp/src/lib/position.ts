import { getAccessToken, getLocation } from "zmp-sdk/apis";
import { api } from "@/lib/api";
import { t } from "@/lib/i18n";

export type Point = { lat: number; lng: number };

const browserPosition = () =>
  new Promise<Point>((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ lat: coords.latitude, lng: coords.longitude }),
      () => reject(new Error(t.locationFailed)),
      { timeout: 10_000 },
    );
  });

/** Zalo hands out a one-time token that our server turns into coordinates; local development asks the browser. */
export async function currentPosition(): Promise<Point> {
  if (import.meta.env.DEV) return browserPosition();
  try {
    const { token } = await getLocation();
    const accessToken = await getAccessToken();
    if (!token || !accessToken) throw new Error();
    return await api<Point>("/api/auth/zalo/location", { method: "POST", body: { accessToken, token } });
  } catch {
    throw new Error(t.locationFailed);
  }
}
