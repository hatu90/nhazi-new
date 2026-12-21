import { addDays, meterQuantity } from "@/lib/billing/pricing";
import type { IActor, IPropertyScope } from "@/server/shared/actor";
import { ConflictError, NotFoundError } from "@/server/shared/errors";
import type { IUseCase } from "@/server/shared/usecase";
import { nextPeriodEnd, planUsages, type IPlannedUsage } from "../billing/billing.plan";
import type { ILeaseRepository } from "../lease/lease.repository";
import { resolveRent, today } from "../lease/lease.rules";
import { advanceLine, finalize, meterLine, rentLine } from "./lifecycle.plan";
import type { IActivePeriod, ILifecycleContext, IPeriodUsage, IReadingWrite } from "./lifecycle.repository";
import type { IClosePlan, IInvoicePlan, IInvoicePreview, IPlanLine, IResolveForm, IResolveMeter, IResolveMyPeriodPayload, IResolvePeriodCommand, IResolvePeriodResponse } from "./lifecycle.schema";
import { Base } from "./lifecycle.usecases";

const dmy = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
const min = (a: string, b: string) => (a < b ? a : b);
const max = (a: string, b: string) => (a > b ? a : b);
/** The day a meter is read for a period: the day after its last day (or after the subscription's, if it ends earlier). */
const boundary = (u: IPeriodUsage, periodEnd: string) => addDays(min(periodEnd, u.subscriptionEndDate ?? periodEnd), 1);
const metered = (p: IActivePeriod) => p.usages.filter((u): u is IPeriodUsage & { meterId: string } => u.usageBase === "meter" && !!u.meterId);

export interface IAutoCloseResult {
  closed: number;
  /** Leases left as they are, with the reason. */
  skipped: { periodId: string; reason: string }[];
  /** `dryRun` only: what would be looked at. */
  due?: { periodId: string; leaseId: string; endDate: string }[];
}

// ── daily job: close the periods that reached their end date ─────────────────────────
/**
 * Every running period that ends today or earlier becomes `unresolved` and the next one (a month, capped by the lease end)
 * opens, repeated until the lease has a period running past today. Nothing is invoiced. A reading already stored on the
 * boundary is used for both periods. The last period of a lease stays: closing the lease handles it.
 */
export class AutoCloseBillingPeriodsUseCase extends Base implements IUseCase<{ now?: string; dryRun?: boolean } | void, IAutoCloseResult> {
  async execute(input?: { now?: string; dryRun?: boolean } | void): Promise<IAutoCloseResult> {
    const day = input?.now ?? today();
    const due = await this.life.duePeriods(day);
    if (input?.dryRun) return { closed: 0, skipped: [], due: due.map(({ periodId, leaseId, endDate }) => ({ periodId, leaseId, endDate })) };
    const result: IAutoCloseResult = { closed: 0, skipped: [] };
    for (const d of due) {
      let periodId = d.periodId;
      try {
        // bounded: five years of monthly periods
        for (let i = 0; i < 60; i++) {
          const ctx = await this.load(d.propertyId, d.leaseId);
          if (!ctx.active || ctx.active.endDate > day) break;
          periodId = ctx.active.id;
          if (!(await this.roll(d.propertyId, d.leaseId, ctx, ctx.active))) break;
          result.closed++;
        }
      } catch (error) {
        // one broken lease (no rent, no price in force ...) must not stop the others
        console.error("auto-close failed", periodId, error);
        result.skipped.push({ periodId, reason: error instanceof Error ? error.message : String(error) });
      }
    }
    return result;
  }

  /** False when there is nothing to open after this period. */
  private async roll(propertyId: string, leaseId: string, ctx: ILifecycleContext, active: IActivePeriod): Promise<boolean> {
    const leaseEnd = this.leaseEnd(ctx);
    const start = addDays(active.endDate, 1);
    if (leaseEnd && start > leaseEnd) return false;
    const end = nextPeriodEnd(start, leaseEnd);
    const monthly = resolveRent(ctx.lease.rentVersions, start);
    if (monthly === null) throw new ConflictError(`The lease has no rent in force on ${start}`, "RENT_MISSING");

    const closings: IClosePlan["closings"] = [];
    for (const u of metered(active)) {
      if (u.openingValue === null) continue;
      for (const on of [boundary(u, active.endDate), addDays(boundary(u, active.endDate), -1)]) {
        const r = await this.life.findReading(u.meterId, on);
        if (r && r.value >= u.openingValue) {
          closings.push({ usageId: u.id, meterId: u.meterId, on, quantity: meterQuantity(u.openingValue, r.value) });
          break;
        }
      }
    }
    const carried = new Map(closings.map((c) => [c.meterId, c.on]));
    const usages = await planUsages(
      ctx,
      start,
      end,
      async (meterId, on) => {
        const from = on === start ? (carried.get(meterId) ?? on) : on;
        const r = await this.life.findReading(meterId, from);
        return r && { value: r.value, on: from };
      },
      { allowMissing: true },
    );
    const next = { propertyId, leaseId, startDate: start, endDate: end, rentAmount: rentLine(monthly, start, end).amount, usages };
    await this.life.applyAutoClose({ propertyId, leaseId, close: { periodId: active.id, endDate: active.endDate, closings }, next });
    await this.notifier.publish({ event: "billing_period.unresolved", targetType: "billing_period", targetId: active.id, dedupeKey: `billing_period.unresolved:${active.id}:0` });
    return true;
  }
}

// ── resolve an unresolved period ─────────────────────────────────────────────────────
/**
 * Takes the missing boundary readings (each one closes this period and opens the next), marks the period `closed` and issues
 * the invoice a manual close would have: the next period's rent and non-meter services + this period's metered usage.
 * Periods are resolved oldest first.
 */
export class ResolvePeriodUseCase extends Base implements IUseCase<IResolvePeriodCommand, IResolvePeriodResponse> {
  async form(s: IPropertyScope & { periodId: string }): Promise<IResolveForm> {
    await this.manage(s);
    return this.formRun(s.propertyId, s.periodId);
  }
  async preview(c: IResolvePeriodCommand): Promise<IInvoicePreview> {
    await this.manage(c);
    return this.previewRun(c);
  }
  async execute(c: IResolvePeriodCommand): Promise<IResolvePeriodResponse> {
    await this.manage(c);
    return this.run(c);
  }

  // the steps without the authorisation: the landlord and the tenant entry points check who may do it
  async formRun(propertyId: string, periodId: string): Promise<IResolveForm> {
    const { period, next, meters } = await this.context(propertyId, periodId);
    return { periodId, startDate: period.startDate, endDate: period.endDate, lines: this.advanceLines(next), meters: meters.map(({ usage: _u, nextUsage: _n, stored: _s, on: _o, ...m }) => m) };
  }
  async previewRun(c: IResolvePeriodCommand): Promise<IInvoicePreview> {
    const { invoice, keys } = await this.plan(c);
    const items = invoice?.items ?? [];
    return { title: invoice?.title ?? null, dueDate: invoice?.dueDate ?? null, items: items.map((i, n) => ({ key: keys[n], kind: i.kind, title: i.title, amount: i.amount })), total: items.reduce((t, i) => t + i.amount, 0) };
  }
  async run(c: IResolvePeriodCommand): Promise<IResolvePeriodResponse> {
    const { leaseId, readings, closings, openings, invoice } = await this.plan(c);
    const r = await this.life.applyResolve({ propertyId: c.propertyId, leaseId, actor: c.actor, periodId: c.periodId, readings, closings, openings, invoice });
    await this.notifier.publish({ event: "billing_period.closed", targetType: "billing_period", targetId: c.periodId, actorId: c.actor.accountId });
    if (r.invoiceId) await this.notifier.publish({ event: "invoice.created", targetType: "invoice", targetId: r.invoiceId, actorId: c.actor.accountId });
    return { period: await this.periodDetail(c.propertyId, c.periodId), invoice: r.invoiceId ? await this.invoiceDetail(c.propertyId, r.invoiceId) : null };
  }

  async oldestUnresolved(propertyId: string, leaseId: string): Promise<string | null> {
    return (await this.load(propertyId, leaseId)).unresolved[0]?.id ?? null;
  }

  /** The period, the one after it, and every meter that needs a value at the boundary between them. */
  private async context(propertyId: string, periodId: string) {
    const leaseId = await this.life.leaseOfPeriod(propertyId, periodId);
    if (!leaseId) throw new NotFoundError("Billing period");
    const ctx = await this.load(propertyId, leaseId);
    const oldest = ctx.unresolved[0];
    if (!ctx.unresolved.some((p) => p.id === periodId)) throw new ConflictError("The period is already resolved", "PERIOD_RESOLVED");
    if (oldest.id !== periodId) throw new ConflictError(`Resolve the billing period ${dmy(oldest.startDate)} - ${dmy(oldest.endDate)} first`, "PERIOD_UNRESOLVED");
    const period = await this.life.findPeriod(propertyId, { id: periodId });
    const next = period && (await this.life.findPeriod(propertyId, { leaseId, startDate: addDays(period.endDate, 1) }));
    if (!period || !next) throw new ConflictError("The following period is missing", "NEXT_PERIOD_MISSING");

    const nextUsages = new Map(metered(next).map((u) => [u.subscriptionId, u]));
    const wanted = [
      ...metered(period).map((u) => ({ usage: u as IPeriodUsage | null, nextUsage: nextUsages.get(u.subscriptionId) ?? null, meterId: u.meterId, on: boundary(u, period.endDate) })),
      // meters that begin in the following period and have no opening reading yet
      ...metered(next)
        .filter((u) => u.openingValue === null && !period.usages.some((p) => p.subscriptionId === u.subscriptionId))
        .map((u) => ({ usage: null, nextUsage: u as IPeriodUsage | null, meterId: u.meterId, on: max(next.startDate, u.subscriptionStartDate) })),
    ];
    const meters = await Promise.all(
      wanted.map(async (w) => {
        const closingValue = w.usage?.closingValue ?? null;
        /** Readings already stored on the boundary, the day before, or today: typing the same value reuses them. */
        const stored: { on: string; value: number }[] = [];
        for (const on of [w.on, addDays(w.on, -1), today()]) {
          const r = await this.life.findReading(w.meterId, on);
          if (r) stored.push({ on, value: r.value });
        }
        const near = stored.find((r) => r.on !== today() || r.on === w.on);
        return {
          ...w,
          serviceName: (w.usage ?? w.nextUsage!).serviceName,
          openingValue: w.usage?.openingValue ?? null,
          closingValue,
          suggestedValue: closingValue === null ? (near?.value ?? null) : null,
          stored,
          charge: w.usage && { subscriptionId: w.usage.subscriptionId, price: w.usage.price, quantity: closingValue === null ? null : (w.usage.quantity ?? 0) },
        } satisfies IResolveMeter & typeof w & { stored: typeof stored };
      }),
    );
    return { ctx, leaseId, period, next, meters };
  }

  /** Rent and non-meter services of the following period (services added to it meanwhile were invoiced when they were added). */
  private advanceLines(next: IActivePeriod): IPlanLine[] {
    const rent = { ...rentLine(0, next.startDate, next.endDate), amount: next.rentAmount };
    const services = next.usages
      .filter((u) => u.usageBase !== "meter" && !u.billed)
      .map((u): IPlannedUsage => ({
        subscriptionId: u.subscriptionId,
        serviceName: u.serviceName,
        usageBase: u.usageBase,
        quantity: u.quantity,
        price: u.price,
        opening: null,
        from: max(next.startDate, u.subscriptionStartDate),
        to: min(next.endDate, u.subscriptionEndDate ?? next.endDate),
      }));
    return [rent, ...services.map((u) => advanceLine(u, "new"))];
  }

  /** Validates and computes everything resolving does (no writes). */
  private async plan(c: IResolvePeriodCommand) {
    const { ctx, leaseId, next, meters } = await this.context(c.propertyId, c.periodId);
    this.checkReadings(ctx, c.readings);
    const now = new Date().toISOString();
    const readings: IReadingWrite[] = [];
    const closings: IClosePlan["closings"] = [];
    const openings: { usageId: string; meterId: string; on: string }[] = [];
    const meterLines: IPlanLine[] = [];
    for (const m of meters) {
      if (m.closingValue !== null) {
        meterLines.push(meterLine(m.usage!, m.usage!.quantity ?? 0, "closed"));
        continue;
      }
      const typed = c.readings.find((r) => r.meterId === m.meterId);
      if (!typed) throw new ConflictError(`${m.serviceName} needs a meter reading`, "MISSING_READING");
      const same = m.stored.find((r) => r.value === typed.value);
      const on = same?.on ?? today();
      if (!same) {
        if (m.stored.some((r) => r.on === on)) throw new ConflictError(`${m.serviceName}: a different reading already exists on ${dmy(on)}`, "READING_EXISTS");
        readings.push({ meterId: m.meterId, on, value: typed.value, at: now } as IReadingWrite);
      }
      if (m.usage) {
        if (m.usage.openingValue === null) throw new ConflictError(`${m.serviceName} has no opening reading`, "MISSING_READING");
        if (typed.value < m.usage.openingValue) throw new ConflictError(`${m.serviceName}: the reading is lower than the opening reading`, "READING_ORDER");
        const quantity = meterQuantity(m.usage.openingValue, typed.value);
        closings.push({ usageId: m.usage.id, meterId: m.meterId, on, quantity });
        meterLines.push(meterLine(m.usage, quantity, "closed"));
      }
      if (m.nextUsage && m.nextUsage.openingValue === null) openings.push({ usageId: m.nextUsage.id, meterId: m.meterId, on });
    }

    const lines = [...this.advanceLines(next), ...meterLines];
    const items = finalize(lines, c.overrides, c.extraItems);
    const invoice: IInvoicePlan | null = items.length
      ? { kind: "transition", period: "new", title: c.title ?? `Hóa đơn ${dmy(next.startDate)}`, dueDate: c.dueDate ?? today(), items }
      : null;
    return { leaseId, readings, closings, openings, invoice, keys: lines.map((l) => l.key) };
  }
}

/** The tenant's side: the oldest unresolved period of their lease. */
export class ResolveMyPeriodUseCase {
  constructor(private readonly leases: ILeaseRepository, private readonly resolver: ResolvePeriodUseCase) {}
  async form(actor: IActor, leaseId: string): Promise<IResolveForm | null> {
    const { propertyId, periodId } = await this.target(actor, leaseId);
    return periodId ? this.resolver.formRun(propertyId, periodId) : null;
  }
  async preview(actor: IActor, leaseId: string, payload: IResolveMyPeriodPayload) {
    return this.resolver.previewRun(await this.command(actor, leaseId, payload));
  }
  async execute(actor: IActor, leaseId: string, payload: IResolveMyPeriodPayload) {
    const r = await this.resolver.run(await this.command(actor, leaseId, payload));
    return { closedPeriodId: r.period.id, invoiceId: r.invoice?.id ?? null };
  }
  private async target(actor: IActor, leaseId: string) {
    const lease = await this.leases.findByTenant(actor.accountId, leaseId);
    if (!lease) throw new NotFoundError("Lease");
    return { propertyId: lease.propertyId, periodId: await this.resolver.oldestUnresolved(lease.propertyId, leaseId) };
  }
  private async command(actor: IActor, leaseId: string, payload: IResolveMyPeriodPayload): Promise<IResolvePeriodCommand> {
    const { propertyId, periodId } = await this.target(actor, leaseId);
    if (!periodId) throw new ConflictError("There is no billing period to resolve", "PERIOD_RESOLVED");
    return { actor, propertyId, periodId, readings: payload.readings, overrides: {}, extraItems: [] };
  }
}
