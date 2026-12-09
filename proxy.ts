import { NextResponse, type NextRequest } from "next/server";

/**
 * CORS for the Zalo mini app (miniapp/), which calls the API from its own origin. Auth is a Bearer token (no cookies),
 * so a plain origin allowlist is enough; anything not listed gets no CORS headers and the browser blocks it.
 */
const allowedOrigins = (process.env.MINIAPP_ALLOWED_ORIGINS ?? "https://h5.zdn.vn,zbrowser://h5.zdn.vn")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

// The mini app's dev server takes whichever port is free, so development accepts any localhost one.
const isDevOrigin = (origin: string) => process.env.NODE_ENV !== "production" && /^http:\/\/localhost:\d+$/.test(origin);

export function proxy(request: NextRequest) {
  const response = request.method === "OPTIONS" ? new NextResponse(null, { status: 204 }) : NextResponse.next();
  const origin = request.headers.get("origin");
  response.headers.append("Vary", "Origin");
  if (origin && (allowedOrigins.includes(origin) || isDevOrigin(origin))) {
    response.headers.set("Access-Control-Allow-Origin", origin);
    response.headers.set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
    response.headers.set("Access-Control-Allow-Headers", "Authorization, Content-Type");
    response.headers.set("Access-Control-Max-Age", "86400");
  }
  return response;
}

export const config = { matcher: "/api/:path*" };
