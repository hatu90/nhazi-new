import { getContainer } from "@/server/container";
import { cronRoute, ok } from "@/server/http/route";

// GET|POST /api/cron/billing   Daily job (23:00 Vietnam time): billing periods that reached their end date become
// `unresolved` and the next one opens. Nothing is invoiced. `?dryRun=1` only lists the periods it would look at.
// Authorization: Bearer $CRON_SECRET (same as /api/cron/notifications).
const run = cronRoute(async ({ request }) =>
  ok(await getContainer().autoCloseBillingPeriods.execute({ dryRun: new URL(request.url).searchParams.get("dryRun") === "1" })));
export const GET = run;
export const POST = run;
