import { getContainer } from "@/server/container";
import { adminRoute, ok, parseBody, parseParams } from "@/server/http/route";
import { resolvePeriodPayloadSchema, toResolvePeriodCommand } from "@/server/modules/lifecycle/lifecycle.schema";
import { idParamsSchema } from "@/server/shared/schema";

// POST .../resolve/preview   same body as .../resolve; writes nothing, returns the invoice it would issue.
export const POST = adminRoute(async ({ request, params, scope }) => {
  const { periodId } = parseParams(idParamsSchema("periodId"), params);
  return ok(await getContainer().resolveBillingPeriod.preview(toResolvePeriodCommand(await parseBody(resolvePeriodPayloadSchema, request), scope, periodId)));
});
