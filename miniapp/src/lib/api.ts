import { storage } from "@/lib/storage";

const BASE = (import.meta.env.VITE_API_URL ?? "").replace(/\/+$/, "");
const SESSION_KEY = "session";

export type Session = { token: string; expiresAt: string };

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export function readSession(): Session | null {
  const raw = storage.get(SESSION_KEY);
  if (!raw) return null;
  try {
    const session = JSON.parse(raw) as Session;
    return new Date(session.expiresAt).getTime() > Date.now() + 60_000 ? session : null;
  } catch {
    return null;
  }
}

/** True after a sign-in until sign-out, even once the token has expired. */
export const hasStoredSession = () => storage.get(SESSION_KEY) !== null;
export const saveSession = (session: Session) => storage.set(SESSION_KEY, JSON.stringify(session));
export const clearSession = () => storage.remove(SESSION_KEY);

/** Set by the auth provider: signs in again (silently, once Zalo permissions are granted) after a 401. */
let renewSession: (() => Promise<Session | null>) | null = null;
export const onSessionExpired = (handler: () => Promise<Session | null>) => {
  renewSession = handler;
};

type Options = { method?: "GET" | "POST" | "PATCH" | "DELETE"; body?: unknown };

async function send(path: string, { method = "GET", body }: Options, token: string | null) {
  // A FormData body sets its own multipart Content-Type.
  const isForm = body instanceof FormData;
  try {
    return await fetch(`${BASE}${path}`, {
      method,
      headers: {
        ...(body !== undefined && !isForm ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : isForm ? (body as FormData) : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, "NETWORK", "Network error");
  }
}

/** The backend's envelope: success `{ data }`, failure `{ error: { code, message } }`. */
async function unwrap<T>(response: Response): Promise<T> {
  if (response.status === 204) return undefined as T;
  const body = (await response.json().catch(() => null)) as { data?: T; error?: { code?: string; message?: string } } | null;
  if (!response.ok || !body) {
    throw new ApiError(response.status, body?.error?.code ?? "UNKNOWN", body?.error?.message ?? "Request failed");
  }
  return body.data as T;
}

/** Sends the session token and retries once after a silent re-login. */
export async function api<T>(path: string, options: Options = {}): Promise<T> {
  let response = await send(path, options, readSession()?.token ?? null);
  // Only while a session is stored: a request that loses the race with sign-out must not sign the person back in.
  if (response.status === 401 && renewSession && hasStoredSession()) {
    const renewed = await renewSession();
    if (renewed) response = await send(path, options, renewed.token);
  }
  return unwrap<T>(response);
}

/** Exchanges Zalo's tokens for a session. No 401 retry: it must not loop. */
export const loginRequest = async (accessToken: string, phoneToken?: string) =>
  unwrap<Session>(await send("/api/auth/zalo", { method: "POST", body: { accessToken, phoneToken } }, null));
