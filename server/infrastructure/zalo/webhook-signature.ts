import { createHash, timingSafeEqual } from "node:crypto";

/** Zalo's scheme: field values joined in A-Z key order (objects as JSON), plus the API key, hashed with SHA-256 (hex). */
export function zaloWebhookSignature(data: Record<string, unknown>, apiKey: string): string {
  let content = "";
  for (const key of Object.keys(data).sort()) {
    const value = data[key];
    content += typeof value === "object" && value !== null ? JSON.stringify(value) : String(value);
  }
  return createHash("sha256").update(`${content}${apiKey}`).digest("hex");
}

export function isValidZaloWebhookSignature(data: Record<string, unknown>, header: string | null, apiKey: string): boolean {
  if (!header) return false;
  const expected = Buffer.from(zaloWebhookSignature(data, apiKey));
  const given = Buffer.from(header.trim().toLowerCase());
  return expected.length === given.length && timingSafeEqual(expected, given);
}
