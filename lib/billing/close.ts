/**
 * The invoice that closing or resolving a billing period issues, calculated in the browser from data loaded once.
 * The server calculates it again from the same rules (./lines) when it is confirmed. Pure (no I/O).
 */
import { advanceLine, advanceQuantity, creditLines, liveWindow, meterLine, nextPeriodEnd, priceFor, rentLine, type IChargedLine, type ILine } from "./lines";
import { addDays, meterQuantity, resolvePriceVersion, type IPriceVersion } from "./pricing";

/** GET .../close */
export interface ICloseContext {
  /** The running period. */
  startDate: string;
  endDate: string;
  leaseEnd: string | null;
  rentVersions: { effectiveDate: string; amount: number }[];
  members: { joinedAt: string; leftAt: string | null }[];
  subscriptions: {
    id: string;
    serviceName: string;
    usageBase: "lease" | "device" | "member" | "meter";
    quantity: number;
    details: string | null;
    startDate: string;
    endDate: string | null;
    prices: IPriceVersion[];
  }[];
  /** Metered usages of the running period, with their frozen price. */
  meters: {
    meterId: string;
    subscriptionId: string;
    serviceName: string;
    price: IPriceVersion;
    openingValue: number | null;
    subscriptionEndDate: string | null;
    /** The stored reading of the day after the subscription ended: used instead of the typed one when it ends first. */
    finalReading: number | null;
  }[];
  /** Advance lines already invoiced for the running period: credited when it is cut short. */
  billed: IChargedLine[];
}

/** GET .../resolve: the part of the form the invoice is calculated from. */
export interface IResolveCharges {
  /** Rent and non-meter services of the following period. */
  lines: ILine[];
  meters: {
    meterId: string;
    serviceName: string;
    openingValue: number | null;
    closingValue: number | null;
    /** null: the meter only opens the following period. `quantity`: set when already closed. */
    charge: { subscriptionId: string; price: IPriceVersion; quantity: number | null } | null;
  }[];
}

export interface IInvoiceEstimate {
  /** The title the server gives the invoice (closing only). */
  title: string;
  lines: ILine[];
  total: number;
  /** Why the invoice cannot be calculated; `code` is the one the server would answer with. */
  error: (Error & { code?: string }) | null;
}

const fail = (message: string, code?: string): IInvoiceEstimate => ({ title: "", lines: [], total: 0, error: Object.assign(new Error(message), { code }) });
const done = (lines: ILine[], title = ""): IInvoiceEstimate => ({ title, lines, total: lines.reduce((sum, l) => sum + l.amount, 0), error: null });

/** `nextEnd`: omit for a month-long next period (what the tenant's close does). `readings`: by meter id. */
export function planClose(ctx: ICloseContext, { endDate, nextEnd, readings }: { endDate: string; nextEnd?: string; readings: Record<string, number> }): IInvoiceEstimate {
  const nextStart = addDays(endDate, 1);
  const end = nextEnd ?? nextPeriodEnd(nextStart, ctx.leaseEnd);
  if (endDate < ctx.startDate) return fail(`The last day must be on/after ${ctx.startDate}`);
  if (ctx.leaseEnd && endDate > ctx.leaseEnd) return fail(`The lease ends on ${ctx.leaseEnd}`);

  const quantities = new Map<string, number>();
  for (const m of ctx.meters) {
    const value = m.subscriptionEndDate && m.subscriptionEndDate < endDate ? m.finalReading : (readings[m.meterId] ?? null);
    if (value === null) return fail(`${m.serviceName} needs a meter reading`, "MISSING_READING");
    if (m.openingValue === null) return fail(`${m.serviceName} has no opening reading`, "MISSING_READING");
    if (value < m.openingValue) return fail(`${m.serviceName}: the reading is lower than the opening reading`, "READING_ORDER");
    quantities.set(m.subscriptionId, meterQuantity(m.openingValue, value));
  }

  if (ctx.leaseEnd && nextStart > ctx.leaseEnd) return fail("The lease has already been fully billed: close the lease instead", "LEASE_FULLY_BILLED");
  if (end < nextStart) return fail(`The next period must end on/after ${nextStart}`);
  if (ctx.leaseEnd && end > ctx.leaseEnd) return fail(`The lease ends on ${ctx.leaseEnd}`);
  const monthly = resolvePriceVersion(ctx.rentVersions, nextStart)?.amount;
  if (monthly === undefined) return fail(`The lease has no rent in force on ${nextStart}`, "RENT_MISSING");

  const advance: ILine[] = [];
  for (const s of ctx.subscriptions) {
    const window = liveWindow(s, nextStart, end);
    if (!window) continue;
    const price = priceFor(s.prices, nextStart);
    if (!price) return fail(`${s.serviceName} has no price in force on ${nextStart}`, "PRICE_NOT_IN_FORCE");
    if (s.usageBase === "meter") continue; // billed in arrears
    advance.push(advanceLine({ subscriptionId: s.id, serviceName: s.serviceName, price, quantity: advanceQuantity(s.usageBase, s, ctx.members, window.from), ...window }));
  }

  return done([
    rentLine(monthly, nextStart, end),
    ...advance,
    ...ctx.meters.map((m) => meterLine(m, quantities.get(m.subscriptionId)!, "closed")),
    ...(endDate < ctx.endDate ? creditLines(ctx.billed, ctx.startDate, ctx.endDate, endDate) : []),
  ], `Hóa đơn ${nextStart.slice(8, 10)}/${nextStart.slice(5, 7)}/${nextStart.slice(0, 4)}`);
}

export function planResolve(form: IResolveCharges, readings: Record<string, number>): IInvoiceEstimate {
  const meterLines: ILine[] = [];
  for (const m of form.meters) {
    if (!m.charge) continue;
    let quantity = m.charge.quantity;
    if (m.closingValue === null) {
      const value = readings[m.meterId];
      if (value === undefined) return fail(`${m.serviceName} needs a meter reading`, "MISSING_READING");
      if (m.openingValue === null) return fail(`${m.serviceName} has no opening reading`, "MISSING_READING");
      if (value < m.openingValue) return fail(`${m.serviceName}: the reading is lower than the opening reading`, "READING_ORDER");
      quantity = meterQuantity(m.openingValue, value);
    }
    meterLines.push(meterLine({ serviceName: m.serviceName, ...m.charge }, quantity ?? 0, "closed"));
  }
  return done([...form.lines, ...meterLines]);
}
