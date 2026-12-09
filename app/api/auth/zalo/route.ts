import { getContainer } from "@/server/container";
import { ok, parseBody, publicRoute } from "@/server/http/route";
import { zaloSignInPayloadSchema } from "@/server/modules/identity/identity.schema";

// POST /api/auth/zalo   body: { accessToken, phoneToken? }   Mini-app sign-in: Zalo's tokens for a 24 h session token.
// 403 PHONE_REQUIRED on a first sign-in without `phoneToken`.
export const POST = publicRoute(async ({ request }) => {
  const response = ok(await getContainer().zaloSignIn.execute(await parseBody(zaloSignInPayloadSchema, request)));
  response.headers.set("Cache-Control", "no-store");
  return response;
});
