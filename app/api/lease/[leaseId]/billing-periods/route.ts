import { getContainer } from "@/server/container";
import { authedRoute, ok, parseParams, parseQuery } from "@/server/http/route";
import { myPeriodListQuerySchema } from "@/server/modules/lease/lease.schema";
import { idParamsSchema } from "@/server/shared/schema";

// GET /api/lease/:leaseId/billing-periods   every period of the lease, newest first
export const GET = authedRoute(async ({ request, params, actor }) => {
  const { leaseId } = parseParams(idParamsSchema("leaseId"), params);
  return ok(await getContainer().listMyBillingPeriods.execute({ actor, leaseId, query: parseQuery(myPeriodListQuerySchema, request) }));
});
