/**
 * Invoice lines of a billing period. Pure (no I/O): the server issues invoices with these, the web and mini app preview
 * them with the same code.
 */
import { billedPeople, daysInclusive, prorate, resolvePriceVersion, suggestAmount, usageCost, addDays, type IPriceVersion } from "./pricing";

export interface ILine {
  /** What `overrides` takes to replace the amount. */
  key: string;
  kind: "deposit" | "rent" | "service" | "meter" | "credit" | "other";
  title: string;
  amount: number;
  usage?: { subscriptionId: string; period: "new" | "closed" };
  detail: { quantity: number; price: IPriceVersion; calculatedAmount: number; from?: string; to?: string } | null;
}
export interface ILiveUsage {
  subscriptionId: string;
  serviceName: string;
  quantity: number | null;
  price: IPriceVersion;
  from: string;
  to: string;
}
export interface IMeteredUsage {
  subscriptionId: string;
  serviceName: string;
  price: IPriceVersion;
}
/** A rent / service line already invoiced for a period. */
export interface IChargedLine {
  role: "rent" | "deposit" | "service";
  subscriptionId: string | null;
  title: string;
  /** The days the line covers; null = the whole period. */
  window: { from: string; to: string } | null;
  amount: number;
}

const dmy = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const label = (a: string, b: string) => `${dmy(a)}–${dmy(b)}`;

// ── invoice lines (suggestions) ─────────────────────────────────────────────────────
export const depositLine = (amount: number): ILine => ({ key: "deposit", kind: "deposit", title: "Tiền cọc", amount, detail: null });

/** Rent of a period: the monthly rent prorated by the billing months the period covers. */
export const rentLine = (monthly: number, start: string, end: string): ILine => ({
  key: "rent",
  kind: "rent",
  title: `Tiền thuê ${label(start, end)}`,
  amount: suggestAmount(monthly, start, end),
  detail: null,
});

/** Non-meter service billed in advance: its monthly cost prorated over the days it is live in the period. */
export const advanceLine = (u: ILiveUsage, _period: "new" = "new"): ILine => {
  const quantity = u.quantity ?? 0;
  const calculated = usageCost({ quantity, price: u.price }).amount;
  return {
    key: `service:${u.subscriptionId}`,
    kind: "service",
    title: `${u.serviceName} ${label(u.from, u.to)}`,
    amount: suggestAmount(calculated, u.from, u.to),
    usage: { subscriptionId: u.subscriptionId, period: _period },
    detail: { quantity, price: u.price, calculatedAmount: calculated, from: u.from, to: u.to },
  };
};

/** Meter usage billed in arrears: exactly quantity × frozen price. */
export const meterLine = (u: IMeteredUsage, quantity: number, period: "closed"): ILine => {
  const calculated = usageCost({ quantity, price: u.price }).amount;
  return {
    key: `meter:${u.subscriptionId}`,
    kind: "meter",
    title: `${u.serviceName} ${quantity}`,
    amount: calculated,
    usage: { subscriptionId: u.subscriptionId, period },
    detail: { quantity, price: u.price, calculatedAmount: calculated },
  };
};

// ── unused days of a billed line ────────────────────────────────────────────────────
const addOne = (d: string) => new Date(Date.parse(d + "T00:00:00Z") + 86_400_000).toISOString().slice(0, 10);
/** Days of a line left after `endsOn` (the new last day), out of the days it covers. Lines carry their own window; rent covers the period. */
export function unusedOf(b: IChargedLine, period: { start: string; plannedEnd: string }, endsOn: string): { unused: number; total: number } {
  const from = b.window?.from ?? period.start;
  const to = b.window?.to ?? period.plannedEnd;
  if (endsOn >= to) return { unused: 0, total: daysInclusive(from, to) };
  const first = addOne(endsOn) > from ? addOne(endsOn) : from;
  return { unused: daysInclusive(first, to), total: daysInclusive(from, to) };
}

// ── credit for a period that ends early (advance already invoiced) ───────────────────
/** Negative lines for the unused days of rent / services that were billed for the full planned period. */
export function creditLines(billed: IChargedLine[], start: string, plannedEnd: string, newEnd: string): ILine[] {
  const out: ILine[] = [];
  for (const b of billed) {
    if (b.role === "deposit" || b.amount <= 0) continue;
    const { unused, total } = unusedOf(b, { start, plannedEnd }, newEnd);
    const credit = unused > 0 ? prorate(b.amount, unused, total) : 0;
    if (credit <= 0) continue;
    out.push({
      key: b.role === "rent" ? "credit:rent" : `credit:service:${b.subscriptionId}`,
      kind: "credit",
      title: `Trừ: ${b.title} (${unused}/${total} ngày chưa dùng)`,
      amount: -credit,
      detail: null,
    });
  }
  return out;
}


// ── the next period ─────────────────────────────────────────────────────────────────
const max = (a: string, b: string) => (a > b ? a : b);
const min = (a: string, b: string) => (a < b ? a : b);

/** Same day of the next month (clamped to its last day). */
const addMonth = (date: string) => {
  const [y, m, d] = date.split("-").map(Number);
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(d, last))).toISOString().slice(0, 10);
};

/** Last day of a month-long period starting on `start`, capped by the lease end. */
export const nextPeriodEnd = (start: string, leaseEnd: string | null) => {
  const end = addDays(addMonth(start), -1);
  return leaseEnd && end > leaseEnd ? leaseEnd : end;
};

/** Headcount of the lease members on a date. */
export const headcountOn = (members: { joinedAt: string; leftAt: string | null }[], on: string) =>
  members.filter((m) => m.joinedAt <= on && (m.leftAt === null || m.leftAt > on)).length;

/** The days of [start, end] a subscription is live, or null. */
export const liveWindow = (sub: { startDate: string; endDate: string | null }, start: string, end: string) =>
  sub.startDate > end || (sub.endDate && sub.endDate < start) ? null : { from: max(start, sub.startDate), to: sub.endDate ? min(end, sub.endDate) : end };

/** The version in force on `on`; when none is, the very next one that comes into force. */
export const priceFor = <T extends { effectiveDate: string }>(versions: T[], on: string): T | null =>
  resolvePriceVersion(versions, on) ?? versions.filter((v) => v.effectiveDate > on).sort((a, b) => (a.effectiveDate < b.effectiveDate ? -1 : 1))[0] ?? null;

/** Quantity of a non-meter service: lease 1 · device the subscribed count · member the registered people. */
export const advanceQuantity = (
  usageBase: "lease" | "device" | "member" | "meter",
  sub: { quantity: number; details: string | null },
  members: { joinedAt: string; leftAt: string | null }[],
  from: string,
) => (usageBase === "device" ? sub.quantity : usageBase === "member" ? billedPeople(sub, headcountOn(members, from)) : 1);
