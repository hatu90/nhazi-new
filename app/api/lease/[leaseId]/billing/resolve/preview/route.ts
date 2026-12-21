import { getContainer } from "@/server/container";
import { authedRoute, ok, parseBody, parseParams } from "@/server/http/route";
import { resolveMyPeriodPayloadSchema } from "@/server/modules/lifecycle/lifecycle.schema";
import { idParamsSchema } from "@/server/shared/schema";

// POST /api/lease/:leaseId/billing/resolve/preview   writes nothing, returns the invoice that resolving would issue.
export const POST = authedRoute(async ({ request, params, actor }) => {
  const { leaseId } = parseParams(idParamsSchema("leaseId"), params);
  return ok(await getContainer().resolveMyPeriod.preview(actor, leaseId, await parseBody(resolveMyPeriodPayloadSchema, request)));
});
