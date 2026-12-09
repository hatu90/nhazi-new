import { getContainer } from "@/server/container";
import { ok, parseParams, publicRoute } from "@/server/http/route";
import { idParamsSchema } from "@/server/shared/schema";

// GET /api/public/properties/:propertyId
export const GET = publicRoute(async ({ params }) => {
  const { propertyId } = parseParams(idParamsSchema("propertyId"), params);
  const { getPublicProperty, publicFileUrl } = getContainer();
  const property = await getPublicProperty.execute({ propertyId });
  // Header image first, then the gallery, without repeating it.
  const keys = [...new Set([property.headerImage, ...property.images].filter((key): key is string => Boolean(key)))];
  return ok({ ...property, imageUrls: keys.map((key) => publicFileUrl(key)) });
});
