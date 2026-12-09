import { getContainer } from "@/server/container";
import { ok, parseQuery, publicRoute } from "@/server/http/route";
import { placeSearchQuerySchema } from "@/server/modules/location/location.schema";

// GET /api/public/places?q=   Coordinates for a typed address.
export const GET = publicRoute(async ({ request }) => ok(await getContainer().searchPlaces.execute(parseQuery(placeSearchQuerySchema, request))));
