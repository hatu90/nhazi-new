import { NextResponse } from "next/server";
import { z } from "zod";
import { getContainer } from "@/server/container";
import { publicRoute, parseBody } from "@/server/http/route";
import { isValidZaloWebhookSignature } from "@/server/infrastructure/zalo/webhook-signature";
import { UnauthorizedError } from "@/server/shared/errors";

const eventSchema = z.looseObject({ event: z.string(), userId: z.string().min(1) });

// POST /api/webhooks/zalo   Zalo reports events about the Mini App. Set this URL under "Open APIs" at
// mini.zalo.me/developers. No sign-in: the X-ZEvent-Signature header (signed with ZALO_WEBHOOK_API_KEY) proves it came from Zalo.
// Only `user.revoke.consent` is handled: the person withdrew consent, so their Zalo data is erased.
export const POST = publicRoute(async ({ request }) => {
  const apiKey = process.env.ZALO_WEBHOOK_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: { code: "ZALO_WEBHOOK_DISABLED", message: "ZALO_WEBHOOK_API_KEY is not configured" } }, { status: 503 });
  }
  const body = await parseBody(eventSchema, request);
  if (!isValidZaloWebhookSignature(body, request.headers.get("x-zevent-signature"), apiKey)) throw new UnauthorizedError();
  if (body.event === "user.revoke.consent") await getContainer().zaloRevokeConsent.execute({ zaloUserId: body.userId });
  return NextResponse.json({ data: { success: true } });
});
