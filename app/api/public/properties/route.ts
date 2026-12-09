import { getContainer } from "@/server/container";
import { ok, parseQuery, publicRoute } from "@/server/http/route";
import { propertySearchQuerySchema } from "@/server/modules/property/property.schema";

// GET /api/public/properties?q=&provinceCode=&wardCode=&category=&minPrice=&maxPrice=&page=&pageSize=
export const GET = publicRoute(async ({ request }) => {
  const query = parseQuery(propertySearchQuerySchema, request);
  const { searchProperties, publicFileUrl } = getContainer();
  const result = await searchProperties.execute(query);
  // Clients without the storage configuration (the mini app) need ready-made image URLs.
  const items = result.items.map((p) => ({ ...p, headerImageUrl: p.headerImage ? publicFileUrl(p.headerImage) : null }));
  return ok({ ...result, items });
});
