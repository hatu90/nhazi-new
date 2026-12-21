import { advanceQuantity, liveWindow, priceFor } from "@/lib/billing/lines";
import { ConflictError } from "@/server/shared/errors";
import type { INewUsage, IOpenContext } from "./billing.repository";

export { headcountOn, nextPeriodEnd } from "@/lib/billing/lines";

/** Pure planning for a billing period. Reads are injected so callers can overlay readings that are not stored yet. */
export type IReadingAt = (meterId: string, on: string) => Promise<{ value: number; on?: string } | null>;

export interface IPlannedUsage extends INewUsage {
  serviceName: string;
  usageBase: IOpenContext["subscriptions"][number]["service"]["usageBase"];
  /** The days of the period this subscription is live: max(period start, sub start) .. min(period end, sub end). */
  from: string;
  to: string;
}

/**
 * One usage per live subscription, with:
 *  - the FROZEN price: the version in force on the period's first day
 *  - meter  : opening reading (meter + date); quantity unknown until the period closes
 *  - lease  : 1 · device : the subscribed count · member : the registered people (billedPeople)
 */
/** `allowMissing`: a meter without its opening reading is planned with `opening: null` (filled when the previous period is resolved). */
export async function planUsages(ctx: IOpenContext, start: string, end: string, readingAt: IReadingAt, { allowMissing = false } = {}): Promise<IPlannedUsage[]> {
  const out: IPlannedUsage[] = [];
  for (const sub of ctx.subscriptions) {
    const window = liveWindow(sub, start, end);
    if (!window) continue; // not live in this period
    const price = priceFor(sub.service.prices, start);
    if (!price) throw new ConflictError(`${sub.service.name} has no price in force on ${start}`, "PRICE_NOT_IN_FORCE");
    const { from, to } = window;
    const base = { subscriptionId: sub.id, price, serviceName: sub.service.name, usageBase: sub.service.usageBase, from, to };
    if (sub.service.usageBase === "meter") {
      const opening = sub.meterId ? await readingAt(sub.meterId, from) : null;
      if (!sub.meterId || (!opening && !allowMissing)) throw new ConflictError(`${sub.service.name} needs a meter reading on ${from}`, "MISSING_READING");
      out.push({ ...base, opening: opening && { meterId: sub.meterId, on: opening.on ?? from }, quantity: null });
      continue;
    }
    const quantity = advanceQuantity(sub.service.usageBase, sub, ctx.members, from);
    out.push({ ...base, opening: null, quantity });
  }
  return out;
}
