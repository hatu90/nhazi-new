import { useNavigate } from "react-router-dom";
import { daysUntil, dueLabel, Meter } from "@/components/home/shared";
import { formatDate, formatMoney } from "@/lib/format";
import { t } from "@/lib/i18n";
import type { Lease, Rental } from "@/lib/types";
import { Ico, Row, Section, StatusBadge } from "@/components/ui";

/** How far the running period is, or when the lease starts. */
function Period({ lease, period }: { lease: Lease; period: Rental["period"] }) {
  const upcoming = lease.status === "upcoming";
  if (upcoming || !period) {
    return (
      <div className="meter-block">
        <div className="meter-head">
          <span>{upcoming ? t.startDate : t.billingPeriod}</span>
          <b>{upcoming ? formatDate(lease.startDate) : "—"}</b>
        </div>
      </div>
    );
  }
  const left = daysUntil(period.endDate);
  const length = left - daysUntil(period.startDate);
  return (
    <div className="meter-block" data-tone={left <= 0 ? "warning" : undefined}>
      <div className="meter-head">
        <span>
          {t.billingPeriod} · {formatDate(period.startDate).slice(0, 5)} – {formatDate(period.endDate).slice(0, 5)}
        </span>
        <b>{left > 0 ? t.daysLeft(left) : t.readyToClose}</b>
      </div>
      <Meter label={t.billingPeriod} ratio={length > 0 ? (length - left) / length : 1} />
    </div>
  );
}

/** A home: where it is, what is owed, when the next bill comes, and what one does about it. */
function RentalCard({ lease, rental }: { lease: Lease; rental: Rental | undefined }) {
  const navigate = useNavigate();
  const base = `/leases/${lease.id}`;
  const actions = [
    { icon: "zi-note", label: t.invoices, to: `${base}/invoices` },
    { icon: "zi-chat", label: t.requests, to: `${base}/requests` },
    { icon: "zi-plus-circle", label: t.newRequest, to: `${base}/requests/new` },
  ];
  const unpaid = rental?.unpaid;
  return (
    <div className="card entity">
      <button type="button" className="entity-head" onClick={() => navigate(base)}>
        <span className="entity-avatar">
          <Ico name="zi-home" size={22} />
        </span>
        <span className="grow">
          <span className="entity-title">{lease.propertyName}</span>
          <span className="entity-sub">{rental?.address}</span>
        </span>
        {lease.status === "active" ? <Ico name="zi-chevron-right" /> : <StatusBadge status={lease.status} />}
      </button>
      <div className="tags">
        <span className="tag tag-strong">{lease.unitName}</span>
        {rental ? (
          <>
            <span className="tag">
              {t.floor} {rental.floor}
            </span>
            <span className="tag">{rental.area} m²</span>
          </>
        ) : null}
        <span className="tag">
          {formatMoney(lease.currentRent)}
          {t.perMonth}
        </span>
      </div>
      {unpaid ? (
        <button
          type="button"
          className="due"
          data-tone={unpaid.overdue ? "danger" : unpaid.count ? "primary" : "success"}
          // One bill opens directly; otherwise the list.
          onClick={() => navigate(unpaid.count === 1 && unpaid.next ? `${base}/invoices/${unpaid.next.invoiceId}` : `${base}/invoices`)}
        >
          <span className="grow">
            <span className="due-label">
              {t.outstandingInvoices}
              {unpaid.count ? ` · ${unpaid.count}` : ""}
            </span>
            <span className="due-amount">{unpaid.count ? formatMoney(unpaid.amount) : rental?.awaitingAmount ? formatMoney(0) : t.allPaid}</span>
            {unpaid.next ? <span className="due-when">{dueLabel(unpaid.next.dueDate)}</span> : null}
          </span>
          <span className="due-go">
            <Ico name={unpaid.count ? "zi-chevron-right" : "zi-check"} size={20} />
          </span>
        </button>
      ) : null}
      {rental?.awaitingAmount ? (
        <div className="note">
          <Ico name="zi-clock-1" />
          <span className="grow">{t.unconfirmedPayments}</span>
          <b>{formatMoney(rental.awaitingAmount)}</b>
        </div>
      ) : null}
      <Period lease={lease} period={rental?.period ?? null} />
      <div className="entity-actions">
        {actions.map((action) => (
          <button key={action.to} type="button" onClick={() => navigate(action.to)}>
            <Ico name={action.icon} size={20} />
            <span>{action.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function Rentals({ leases, rentals }: { leases: Lease[]; rentals: Rental[] }) {
  const navigate = useNavigate();
  const byLease = new Map(rentals.map((r) => [r.leaseId, r]));
  // An ended lease keeps its card while something is still owed on it.
  const shown = (lease: Lease) => lease.status !== "ended" || !!byLease.get(lease.id)?.unpaid.count;
  const current = leases.filter(shown);
  const past = leases.filter((lease) => !shown(lease));
  return (
    <>
      {current.length ? (
        <Section title={t.rentals}>
          {current.map((lease) => (
            <RentalCard key={lease.id} lease={lease} rental={byLease.get(lease.id)} />
          ))}
        </Section>
      ) : null}
      {past.length ? (
        <Section title={t.pastLeases}>
          {past.map((lease) => (
            <Row key={lease.id} title={lease.unitName} detail={lease.propertyName} trailing={<StatusBadge status={lease.status} />} onClick={() => navigate(`/leases/${lease.id}`)} />
          ))}
        </Section>
      ) : null}
    </>
  );
}
