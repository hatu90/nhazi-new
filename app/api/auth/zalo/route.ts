import { getContainer } from "@/server/container";
import { ok, parseBody, publicRoute } from "@/server/http/route";
import { zaloSignInPayloadSchema } from "@/server/modules/identity/identity.schema";

// POST /api/auth/zalo   body: { accessToken }   Mini-app sign-in: Zalo's access token for a 24 h session token.
// A new person gets an account without a phone number: see /api/auth/zalo/phone.
export const POST = publicRoute(async ({ request }) => {
  const response = ok(await getContainer().zaloSignIn.execute(await parseBody(zaloSignInPayloadSchema, request)));
  response.headers.set("Cache-Control", "no-store");
  return response;
});
