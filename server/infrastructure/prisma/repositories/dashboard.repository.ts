import type { IDashboardRepository } from "@/server/modules/dashboard/dashboard.repository";
import type { IDashboardResponse, IDuePeriod, IOverdueInvoice, IPendingPayment, IPortfolioProperty, IRental } from "@/server/modules/dashboard/dashboard.schema";
import { provinceSchema, wardSchema } from "@/server/modules/property/property.schema";
import type { Prisma, PrismaClient } from "../client";
import { isoDate, isoDateTime, num } from "../mappers";

/** Rows shown per card; the totals count everything. */
const SHOWN = 5;

const sum = (xs: { amount: Prisma.Decimal }[]) => xs.reduce((s, x) => s + num(x.amount), 0);

const address = (p: { street: string; ward: unknown; province: unknown }) => `${p.street}, ${wardSchema.parse(p.ward).name}, ${provinceSchema.parse(p.province).name}`;

const leaseLabel = { select: { unit: { select: { unitName: true } }, property: { select: { propertyName: true } } } } as const;

export class PrismaDashboardRepository implements IDashboardRepository {
  constructor(private readonly db: PrismaClient) {}

  async forAccount(accountId: string, on: Date): Promise<IDashboardResponse> {
    const today = new Date(Date.UTC(on.getUTCFullYear(), on.getUTCMonth(), on.getUTCDate()));
    const monthStart = new Date(Date.UTC(on.getUTCFullYear(), on.getUTCMonth(), 1));
    const nextMonth = new Date(Date.UTC(on.getUTCFullYear(), on.getUTCMonth() + 1, 1));
    const [management, tenant] = await Promise.all([this.management(accountId, today, monthStart, nextMonth), this.tenant(accountId, today, monthStart, nextMonth)]);
    return { management, tenant };
  }

  /** Every property the account is a member of (any role). */
  private async management(accountId: string, today: Date, monthStart: Date, nextMonth: Date): Promise<IDashboardResponse["management"]> {
    const members = await this.db.accountProperty.findMany({ where: { accountId, property: { deletedAt: null } }, select: { propertyId: true } });
    const propertyIds = members.map((m) => m.propertyId);
    const inScope = { propertyId: { in: propertyIds } };
    const running = { deletedAt: null, activatedAt: { not: null }, terminatedAt: null } satisfies Prisma.LeaseWhereInput;
    const live = { ...inScope, deletedAt: null, status: { in: ["pending", "partial"] as ("pending" | "partial")[] }, dueDate: { lt: today } };
    const payment = { deletedAt: null, invoice: { ...inScope, deletedAt: null } };
    const openRequest = { ...inScope, deletedAt: null, status: { in: ["open", "in_progress"] as ("open" | "in_progress")[] } };

    const [units, occupied, dueTotal, due, requestTotal, maintenance, closeLease, requests, overdue, pendingTotal, pending, collected, portfolio] = await Promise.all([
      this.db.unit.count({ where: { ...inScope, deletedAt: null } }),
      this.db.lease.groupBy({ by: ["unitId"], where: { ...inScope, ...running } }),
      this.db.billingPeriod.count({ where: { ...inScope, ...needsAction(today), lease: running } }),
      this.db.billingPeriod.findMany({
        where: { ...inScope, ...needsAction(today), lease: running },
        orderBy: [{ endDate: "asc" }, { id: "asc" }],
        take: SHOWN,
        select: { id: true, status: true, propertyId: true, leaseId: true, startDate: true, endDate: true, lease: leaseLabel },
      }),
      this.db.request.count({ where: openRequest }),
      this.db.request.count({ where: { ...openRequest, type: "maintenance" } }),
      this.db.request.count({ where: { ...openRequest, type: "close_lease" } }),
      this.db.request.findMany({
        where: openRequest,
        orderBy: [{ createdAt: "desc" }, { id: "asc" }],
        take: SHOWN,
        select: { id: true, propertyId: true, type: true, title: true, priority: true, status: true, createdAt: true, property: { select: { propertyName: true } }, unit: { select: { unitName: true } } },
      }),
      this.overdue(live),
      this.db.payment.count({ where: { ...payment, status: "pending" } }),
      this.pendingPayments({ ...payment, status: "pending" }),
      this.db.payment.aggregate({ _sum: { amount: true }, where: { ...payment, status: "confirmed", paidOn: { gte: monthStart, lt: nextMonth } } }),
      this.portfolio(propertyIds, today),
    ]);

    return {
      portfolio,
      properties: { total: propertyIds.length, units, occupiedUnits: occupied.length },
      periodsToClose: { total: dueTotal, items: due.map(toDuePeriod) },
      requests: {
        total: requestTotal,
        maintenance,
        closeLease,
        items: requests.map((r) => ({ id: r.id, propertyId: r.propertyId, propertyName: r.property.propertyName, unitName: r.unit?.unitName ?? null, type: r.type, title: r.title, priority: r.priority, status: r.status, createdAt: isoDateTime(r.createdAt) })),
      },
      overdueInvoices: overdue,
      payments: { total: pendingTotal, items: pending, collectedThisMonth: collected._sum.amount ? num(collected._sum.amount) : 0 },
    };
  }

  /** Every lease the account is a tenant of. */
  private async tenant(accountId: string, today: Date, monthStart: Date, nextMonth: Date): Promise<IDashboardResponse["tenant"]> {
    const mine = { deletedAt: null, accountLeases: { some: { accountId } } } satisfies Prisma.LeaseWhereInput;
    const running = { ...mine, activatedAt: { not: null }, terminatedAt: null } satisfies Prisma.LeaseWhereInput;
    const invoiceOf = { lease: mine, deletedAt: null } satisfies Prisma.InvoiceWhereInput;
    const live = { ...invoiceOf, status: { in: ["pending", "partial"] as ("pending" | "partial")[] }, dueDate: { lt: today } };
    const reported = { deletedAt: null, createdBy: accountId, invoice: invoiceOf };

    const [leases, active, dueTotal, due, overdue, pendingTotal, pending, paid, rentals] = await Promise.all([
      this.db.lease.count({ where: mine }),
      this.db.lease.count({ where: running }),
      this.db.billingPeriod.count({ where: { ...needsAction(today), lease: running } }),
      this.db.billingPeriod.findMany({
        where: { ...needsAction(today), lease: running },
        orderBy: [{ endDate: "asc" }, { id: "asc" }],
        take: SHOWN,
        select: { id: true, status: true, propertyId: true, leaseId: true, startDate: true, endDate: true, lease: leaseLabel },
      }),
      this.overdue(live),
      this.db.payment.count({ where: { ...reported, status: "pending" } }),
      this.pendingPayments({ ...reported, status: "pending" }),
      this.db.payment.aggregate({ _sum: { amount: true }, where: { ...reported, status: "confirmed", paidOn: { gte: monthStart, lt: nextMonth } } }),
      this.rentals(accountId, today),
    ]);

    return {
      rentals,
      leases: { total: leases, active },
      periodsToClose: { total: dueTotal, items: due.map(toDuePeriod) },
      overdueInvoices: overdue,
      payments: { total: pendingTotal, items: pending, paidThisMonth: paid._sum.amount ? num(paid._sum.amount) : 0 },
    };
  }

  private async portfolio(propertyIds: string[], today: Date): Promise<IPortfolioProperty[]> {
    const inScope = { propertyId: { in: propertyIds } };
    const unpaid = { ...inScope, deletedAt: null, status: { in: ["pending", "partial"] as ("pending" | "partial")[] } };
    const [properties, units, occupied, invoices, overdue, requests, payments] = await Promise.all([
      this.db.property.findMany({
        where: { id: { in: propertyIds } },
        orderBy: [{ propertyName: "asc" }, { id: "asc" }],
        select: { id: true, propertyName: true, category: true, street: true, ward: true, province: true },
      }),
      this.db.unit.groupBy({ by: ["propertyId"], where: { ...inScope, deletedAt: null }, _count: { _all: true } }),
      this.db.lease.groupBy({ by: ["propertyId", "unitId"], where: { ...inScope, deletedAt: null, activatedAt: { not: null }, terminatedAt: null } }),
      this.db.invoice.groupBy({ by: ["propertyId"], where: unpaid, _count: { _all: true } }),
      this.db.invoice.groupBy({ by: ["propertyId"], where: { ...unpaid, dueDate: { lt: today } }, _count: { _all: true } }),
      this.db.request.groupBy({ by: ["propertyId", "priority"], where: { ...inScope, deletedAt: null, status: { in: ["open", "in_progress"] } }, _count: { _all: true } }),
      // A payment has no property of its own, so it is counted through its invoice.
      this.db.payment.findMany({ where: { deletedAt: null, status: "pending", invoice: { ...inScope, deletedAt: null } }, select: { invoice: { select: { propertyId: true } } } }),
    ]);
    const countOf = (rows: { propertyId: string; _count: { _all: number } }[], id: string) => rows.filter((r) => r.propertyId === id).reduce((s, r) => s + r._count._all, 0);
    return properties.map((p) => ({
      id: p.id,
      name: p.propertyName,
      category: p.category,
      address: address(p),
      units: countOf(units, p.id),
      occupiedUnits: occupied.filter((l) => l.propertyId === p.id).length,
      unpaidInvoices: countOf(invoices, p.id),
      overdueInvoices: countOf(overdue, p.id),
      openRequests: countOf(requests, p.id),
      urgentRequests: countOf(requests.filter((r) => r.priority === "urgent"), p.id),
      pendingPayments: payments.filter((x) => x.invoice.propertyId === p.id).length,
    }));
  }

  /** Every lease of the tenant, drafts included (their list has them, and they can be billed), with what it owes and its running period. */
  private async rentals(accountId: string, today: Date): Promise<IRental[]> {
    const leases = await this.db.lease.findMany({
      where: { deletedAt: null, accountLeases: { some: { accountId } } },
      select: {
        id: true,
        activatedAt: true,
        unit: { select: { floor: true, area: true } },
        property: { select: { street: true, ward: true, province: true } },
        terminatedAt: true,
        billingPeriods: { where: { status: { in: ["active", "unresolved"] } }, orderBy: { startDate: "asc" }, select: { status: true, startDate: true, endDate: true } },
        invoices: {
          where: { deletedAt: null, status: { in: ["pending", "partial"] } },
          orderBy: [{ dueDate: "asc" }, { id: "asc" }],
          select: { id: true, amount: true, dueDate: true, payments: { where: { deletedAt: null, status: { in: ["pending", "confirmed"] } }, select: { amount: true, status: true } } },
        },
      },
    });
    return leases.map((lease) => {
      // What was reported and awaits confirmation is not asked for again.
      const owing = lease.invoices.map((i) => ({ id: i.id, dueDate: i.dueDate, left: num(i.amount) - sum(i.payments) })).filter((i) => i.left > 0);
      const [next] = owing;
      const period = lease.billingPeriods.find((p) => p.status === "active");
      // The rule of `needsAction`, on a lease that still runs.
      const due = !lease.activatedAt || lease.terminatedAt ? [] : lease.billingPeriods.filter((p) => p.status === "unresolved" || p.endDate <= today);
      const pending = lease.invoices.flatMap((i) => i.payments.filter((p) => p.status === "pending"));
      return {
        leaseId: lease.id,
        address: address(lease.property),
        floor: lease.unit.floor,
        area: num(lease.unit.area),
        unpaid: {
          count: owing.length,
          amount: owing.reduce((s, i) => s + i.left, 0),
          overdue: !!next && next.dueDate < today,
          next: next ? { invoiceId: next.id, dueDate: isoDate(next.dueDate) } : null,
        },
        awaitingAmount: sum(pending),
        periodsToClose: due.length,
        period: period ? { startDate: isoDate(period.startDate), endDate: isoDate(period.endDate) } : null,
      };
    });
  }

  /** Overdue invoices, oldest due date first, each with what is still owed (confirmed payments only count). */
  private async overdue(where: Prisma.InvoiceWhereInput): Promise<IDashboardResponse["tenant"]["overdueInvoices"]> {
    const rows = await this.db.invoice.findMany({
      where,
      orderBy: [{ dueDate: "asc" }, { id: "asc" }],
      select: {
        id: true, propertyId: true, leaseId: true, title: true, amount: true, dueDate: true,
        lease: leaseLabel,
        payments: { where: { deletedAt: null, status: "confirmed" }, select: { amount: true } },
      },
    });
    const all: IOverdueInvoice[] = rows.map((r) => ({
      id: r.id, propertyId: r.propertyId, propertyName: r.lease.property.propertyName, leaseId: r.leaseId, unitName: r.lease.unit.unitName,
      title: r.title, dueDate: isoDate(r.dueDate), outstanding: num(r.amount) - sum(r.payments),
    }));
    return { total: all.length, outstanding: all.reduce((s, i) => s + i.outstanding, 0), items: all.slice(0, SHOWN) };
  }

  private async pendingPayments(where: Prisma.PaymentWhereInput): Promise<IPendingPayment[]> {
    const rows = await this.db.payment.findMany({
      where,
      orderBy: [{ paidOn: "asc" }, { id: "asc" }],
      take: SHOWN,
      select: { id: true, invoiceId: true, amount: true, paidOn: true, invoice: { select: { propertyId: true, leaseId: true, lease: leaseLabel } } },
    });
    return rows.map((r) => ({
      id: r.id, invoiceId: r.invoiceId, propertyId: r.invoice.propertyId, propertyName: r.invoice.lease.property.propertyName,
      leaseId: r.invoice.leaseId, unitName: r.invoice.lease.unit.unitName, amount: num(r.amount), paidOn: isoDate(r.paidOn),
    }));
  }
}

/** Periods somebody has to act on. */
const needsAction = (today: Date): Prisma.BillingPeriodWhereInput => ({ OR: [{ status: "unresolved" }, { status: "active", endDate: { lte: today } }] });

const toDuePeriod = (r: { id: string; status: string; propertyId: string; leaseId: string; startDate: Date; endDate: Date; lease: { unit: { unitName: string }; property: { propertyName: string } } }): IDuePeriod => ({
  id: r.id, status: r.status as IDuePeriod["status"], propertyId: r.propertyId, propertyName: r.lease.property.propertyName, leaseId: r.leaseId, unitName: r.lease.unit.unitName,
  startDate: isoDate(r.startDate), endDate: isoDate(r.endDate),
});
