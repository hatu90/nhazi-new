import { getContainer } from "@/server/container";
import { authedRoute, ok, parseBody, parseParams } from "@/server/http/route";
import { resolveMyPeriodPayloadSchema } from "@/server/modules/lifecycle/lifecycle.schema";
import { idParamsSchema } from "@/server/shared/schema";

// GET  /api/lease/:leaseId/billing/resolve   the oldest unresolved period and its meters (null: nothing to resolve)
// POST /api/lease/:leaseId/billing/resolve   { readings: [{ meterId, value }] }  -> closes it and issues the invoice
export const GET = authedRoute(async ({ params, actor }) =>
  ok(await getContainer().resolveMyPeriod.form(actor, parseParams(idParamsSchema("leaseId"), params).leaseId)));
export const POST = authedRoute(async ({ request, params, actor }) => {
  const { leaseId } = parseParams(idParamsSchema("leaseId"), params);
  return ok(await getContainer().resolveMyPeriod.execute(actor, leaseId, await parseBody(resolveMyPeriodPayloadSchema, request)));
});
