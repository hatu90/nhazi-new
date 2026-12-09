import { getContainer } from "@/server/container";
import { ok, parseBody, publicRoute } from "@/server/http/route";
import { zaloLocationPayloadSchema } from "@/server/modules/location/location.schema";

// POST /api/auth/zalo/location   body: { accessToken, token }   Zalo's getLocation() token -> { lat, lng }. No sign-in.
export const POST = publicRoute(async ({ request }) => {
  const response = ok(await getContainer().resolveZaloLocation.execute(await parseBody(zaloLocationPayloadSchema, request)));
  response.headers.set("Cache-Control", "no-store");
  return response;
});
