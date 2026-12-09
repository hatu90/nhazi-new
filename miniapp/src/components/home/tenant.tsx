import { useQueries } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { Button } from "zmp-ui";
import { api } from "@/lib/api";
import { formatDate, formatMoney } from "@/lib/format";
import { useGet } from "@/lib/hooks";
import { invoiceTitle, t } from "@/lib/i18n";
import type { Dashboard, Invoice, Lease, MyBilling, Paginated } from "@/lib/types";
import { daysUntil, dueLabel, Meter, TaskList, type Task } from "@/components/home/shared";
import { Ico, Loading, Row, Section, StatusBadge } from "@/components/ui";

/** Invoices still owing on every lease, oldest due date first. */
function useUnpaid(leases: Lease[]) {
  const paths = leases.flatMap((lease) => ["pending", "partial"].map((status) => `/api/lease/${lease.id}/invoices?status=${status}&pageSize=100`));
  const queries = useQueries({ queries: paths.map((path) => ({ queryKey: [path], queryFn: () => api<Paginated<Invoice>>(path) })) });
  return {
    loading: queries.some((q) => q.isPending),
    failed: queries.some((q) => q.isError && !q.data),
    retry: () => queries.forEach((q) => void q.refetch()),
    invoices: queries.flatMap((q) => q.data?.items ?? []).sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
  };
}

/** The one question a tenant opens the app with: do I owe anything, and by when? */
function Balance({ unpaid, reported }: { unpaid: ReturnType<typeof useUnpaid>; reported: Dashboard["tenant"]["payments"]["items"] }) {
  const navigate = useNavigate();
  if (unpaid.loading) return <div className="hero-card" data-tone="neutral"><Loading /></div>;
  // Never "all paid" on a partial answer.
  if (unpaid.failed) {
    return (
      <div className="hero-card" data-tone="neutral">
        <div className="hero-label">{t.loadFailed}</div>
        <button type="button" className="hero-button" onClick={unpaid.retry}>
          {t.retry}
        </button>
      </div>
    );
  }
  // What was reported and awaits confirmation is not asked for again.
  const owing = unpaid.invoices
    .map((invoice) => {
      const sent = reported.filter((p) => p.invoiceId === invoice.id).reduce((sum, p) => sum + p.amount, 0);
      return { invoice, left: invoice.amount - invoice.paidAmount - sent };
    })
    .filter((row) => row.left > 0);

  if (!owing.length) {
    const waiting = reported.length > 0;
    return (
      <div className="hero-card" data-tone="success">
        <div className="row">
          <Ico name={waiting ? "zi-clock-1" : "zi-check-circle-solid"} size={28} />
          <div className="hero-title">{waiting ? t.awaitingConfirm : t.allPaid}</div>
        </div>
        <div className="hero-label">{waiting ? t.paymentSent : t.allPaidHint}</div>
      </div>
    );
  }

  const next = owing[0];
  const late = daysUntil(next.invoice.dueDate) < 0;
  return (
    <div className="hero-card" data-tone={late ? "danger" : "primary"}>
      <div className="hero-label">{late ? t.overdue : t.toPay}</div>
      <div className="hero-amount">{formatMoney(owing.reduce((sum, row) => sum + row.left, 0))}</div>
      <div className="hero-label">
        {invoiceTitle(next.invoice.title)} · {dueLabel(next.invoice.dueDate)}
        {owing.length > 1 ? ` · ${t.moreInvoices(owing.length - 1)}` : ""}
      </div>
      <button type="button" className="hero-button" onClick={() => navigate(`/leases/${next.invoice.leaseId}/invoices/${next.invoice.id}`)}>
        {t.payNow}
      </button>
    </div>
  );
}

function PeriodProgress({ leaseId }: { leaseId: string }) {
  const { data } = useGet<MyBilling>(`/api/lease/${leaseId}/billing`);
  const period = data?.current;
  if (!period) return null;
  const left = daysUntil(period.endDate);
  const length = left - daysUntil(period.startDate) + 1;
  return (
    <div className="period">
      <div className="row-between muted">
        <span>
          {t.currentPeriod} · {formatDate(period.startDate)} – {formatDate(period.endDate)}
        </span>
        <b>{left > 0 ? t.daysLeft(left) : t.readyToClose}</b>
      </div>
      <Meter label={t.currentPeriod} ratio={(length - left) / length} />
    </div>
  );
}

/** A home, with everything one does about it a single tap away. */
function LeaseCard({ lease }: { lease: Lease }) {
  const navigate = useNavigate();
  const base = `/leases/${lease.id}`;
  const actions = [
    { icon: "zi-note", label: t.invoices, to: `${base}/invoices` },
    { icon: "zi-chat", label: t.requests, to: `${base}/requests` },
    { icon: "zi-plus-circle", label: t.newRequest, to: `${base}/requests/new` },
  ];
  return (
    <div className="card">
      <button type="button" className="lease-head" onClick={() => navigate(base)}>
        <span className="row-between">
          <span className="title">{lease.unitName}</span>
          <StatusBadge status={lease.status} />
        </span>
        <span className="sub">{lease.propertyName}</span>
        <span className="lease-rent">
          <b>{formatMoney(lease.currentRent)}</b>
          <span className="muted">{t.perMonth}</span>
        </span>
        {lease.status === "upcoming" ? <span className="sub">{t.startDate}: {formatDate(lease.startDate)}</span> : null}
      </button>
      {lease.status === "active" ? <PeriodProgress leaseId={lease.id} /> : null}
      <div className="lease-actions">
        {actions.map((action) => (
          <button key={action.to} type="button" onClick={() => navigate(action.to)}>
            <Ico name={action.icon} size={22} />
            <span>{action.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function TenantHome({ leases, dashboard }: { leases: Lease[]; dashboard: Dashboard["tenant"] }) {
  const navigate = useNavigate();
  const unpaid = useUnpaid(leases);
  const current = leases.filter((lease) => lease.status !== "ended");
  const ended = leases.filter((lease) => lease.status === "ended");
  const tasks: Task[] = [
    ...dashboard.periodsToClose.items.map((p) => ({
      key: p.id,
      icon: "zi-calendar",
      tone: "warning" as const,
      title: `${t.closePeriod} · ${p.unitName}`,
      detail: `${p.propertyName} · ${formatDate(p.endDate)}`,
      onClick: () => navigate(`/leases/${p.leaseId}`),
    })),
    ...dashboard.payments.items.map((p) => ({
      key: p.id,
      icon: "zi-clock-1",
      tone: "info" as const,
      title: t.awaitingConfirm,
      detail: `${p.unitName} · ${formatDate(p.paidOn)}`,
      value: formatMoney(p.amount),
      onClick: () => navigate(`/leases/${p.leaseId}/invoices/${p.invoiceId}`),
    })),
  ];
  return (
    <>
      <Section>
        <Balance unpaid={unpaid} reported={dashboard.payments.items} />
      </Section>
      {tasks.length ? (
        <Section title={t.attention}>
          <TaskList tasks={tasks} />
        </Section>
      ) : null}
      {current.length ? (
        <Section title={t.myHomes}>
          {current.map((lease) => (
            <LeaseCard key={lease.id} lease={lease} />
          ))}
        </Section>
      ) : (
        <Section>
          <Button fullWidth variant="secondary" onClick={() => navigate("/search")}>
            {t.findHome}
          </Button>
        </Section>
      )}
      {ended.length ? (
        <Section title={t.pastLeases}>
          {ended.map((lease) => (
            <Row key={lease.id} title={lease.unitName} detail={lease.propertyName} trailing={<StatusBadge status={lease.status} />} onClick={() => navigate(`/leases/${lease.id}`)} />
          ))}
        </Section>
      ) : null}
    </>
  );
}
