import { getContainer } from "@/server/container";
import { adminRoute, ok, parseBody, parseParams } from "@/server/http/route";
import { resolvePeriodPayloadSchema, toResolvePeriodCommand } from "@/server/modules/lifecycle/lifecycle.schema";
import { idParamsSchema } from "@/server/shared/schema";

// GET  .../billing-periods/:periodId/resolve   the meters that need a reading
// POST .../billing-periods/:periodId/resolve   { readings: [{meterId, value}], dueDate, title, overrides, extraItems }
// Stores the readings (closing this period, opening the next), closes the period and issues the invoice.
export const GET = adminRoute(async ({ params, scope }) =>
  ok(await getContainer().resolveBillingPeriod.form({ ...scope, ...parseParams(idParamsSchema("periodId"), params) })));
export const POST = adminRoute(async ({ request, params, scope }) => {
  const { periodId } = parseParams(idParamsSchema("periodId"), params);
  return ok(await getContainer().resolveBillingPeriod.execute(toResolvePeriodCommand(await parseBody(resolvePeriodPayloadSchema, request), scope, periodId)));
});
