import { createHmac } from "node:crypto";

import type { IZaloGateway } from "@/server/shared/auth";
import { AppError, UnauthorizedError } from "@/server/shared/errors";

const GRAPH = "https://graph.zalo.me";
const TIMEOUT_MS = 8000;

const rejected = () => new UnauthorizedError("Your Zalo sign-in could not be verified");

/**
 * Proxies commonly drop header names with underscores (Caddy does), so `access_token` and `secret_key` travel to the
 * relay as `X-Zalo-Access-Token` and `X-Zalo-Secret-Key`; deploy/zalo-relay restores Zalo's names.
 */
function relayHeaders(headers: Record<string, string>) {
  const renamed = Object.entries(headers).map(([name, value]) => [name.includes("_") ? `X-Zalo-${name.replaceAll("_", "-")}` : name, value]);
  return { ...Object.fromEntries(renamed), "X-Relay-Key": process.env.ZALO_RELAY_KEY ?? "" };
}

/** Zalo answers HTTP 200 with a non-zero `error` field for bad tokens. */
async function graph(path: string, headers: Record<string, string>): Promise<Record<string, unknown>> {
  // Zalo returns personal data only to Vietnamese IP addresses. A server hosted elsewhere goes through a relay in Vietnam.
  const relay = process.env.ZALO_RELAY_URL?.trim().replace(/\/+$/, "");
  let response: Response;
  try {
    response = await fetch(`${relay || GRAPH}/v2.0${path}`, {
      headers: relay ? relayHeaders(headers) : headers,
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    // Name and code only: an error message can quote a header value, i.e. a token or key.
    const { name, cause } = error as Error & { cause?: { code?: string } };
    console.warn("Zalo Graph API unreachable", { viaRelay: Boolean(relay), name, code: cause?.code });
    throw new AppError(503, "ZALO_UNAVAILABLE", "Zalo could not be reached");
  }
  const body = (await response.json().catch(() => null)) as Record<string, unknown> | null;
  if (!response.ok || !body || (typeof body.error === "number" && body.error !== 0)) {
    // Never log headers: they hold the tokens and secret.
    console.warn("Zalo Graph API rejected a request", { path: path.split("?")[0], status: response.status, error: body?.error, message: body?.message });
    throw rejected();
  }
  return body;
}

class ZaloGraphGateway implements IZaloGateway {
  async getProfile(accessToken: string) {
    // Zalo asks for appsecret_proof on profile lookups: it shows the token was issued to this app. Without the secret
    // (not configured) the request goes without it, as before.
    const secret = process.env.ZALO_APP_SECRET;
    const proof: Record<string, string> = secret ? { appsecret_proof: createHmac("sha256", secret).update(accessToken).digest("hex") } : {};
    const body = await graph("/me?fields=id,name", { access_token: accessToken, ...proof });
    if (typeof body.id !== "string" || !body.id) throw rejected();
    return { id: body.id, name: typeof body.name === "string" ? body.name : null };
  }

  async getLocation(accessToken: string, locationToken: string) {
    const secret = process.env.ZALO_APP_SECRET;
    if (!secret) throw new AppError(503, "ZALO_NOT_CONFIGURED", "Zalo is not configured on the server");
    const body = await graph("/me/info", { access_token: accessToken, code: locationToken, secret_key: secret });
    const data = body.data as { latitude?: unknown; longitude?: unknown } | undefined;
    const lat = Number(data?.latitude ?? NaN);
    const lng = Number(data?.longitude ?? NaN);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) throw rejected();
    return { lat, lng };
  }

  async getPhoneNumber(accessToken: string, phoneToken: string) {
    const secret = process.env.ZALO_APP_SECRET;
    if (!secret) throw new AppError(503, "ZALO_NOT_CONFIGURED", "Zalo sign-in is not configured on the server");
    const body = await graph("/me/info", { access_token: accessToken, code: phoneToken, secret_key: secret });
    const number = (body.data as { number?: unknown } | undefined)?.number;
    if (typeof number !== "string" || !number) throw rejected();
    return number;
  }
}

/** LOCAL DEVELOPMENT ONLY: every sign-in is the person who owns `phone`, whatever tokens arrive. */
class ZaloDevGateway implements IZaloGateway {
  constructor(private readonly phone: string) {}
  async getProfile() {
    return { id: `dev:${this.phone}`, name: "Dev user" };
  }
  async getLocation() {
    return { lat: 10.7769, lng: 106.7009 };
  }
  async getPhoneNumber() {
    return this.phone;
  }
}

/** Zalo, or the placeholder phone in local development. Never the placeholder in production, even if the variable is set. */
export function createZaloGateway(): IZaloGateway {
  const devPhone = process.env.NODE_ENV === "production" ? undefined : process.env.ZALO_DEV_PHONE?.trim();
  return devPhone ? new ZaloDevGateway(devPhone) : new ZaloGraphGateway();
}
