import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ClosePeriodSheet } from "@/components/close-period-sheet";
import { ResolvePeriodSheet } from "@/components/resolve-period-sheet";
import { daysUntil, dueLabel, Meter } from "@/components/home/shared";
import { formatDate, formatMoney } from "@/lib/format";
import { useGet } from "@/lib/hooks";
import { t } from "@/lib/i18n";
import type { Lease, MyBilling, Rental } from "@/lib/types";
import { FormSheet, Ico, Query, Row, Section, StatusBadge } from "@/components/ui";

/** How far the running period is, when there is one. */
function Period({ period }: { period: Rental["period"] }) {
  if (!period) return null;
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

/** The sheet for the period that is due: an older one still waiting for readings goes first. */
function CloseDuePeriod({ leaseId, onClose }: { leaseId: string; onClose: () => void }) {
  const path = `/api/lease/${leaseId}/billing`;
  const billing = useGet<MyBilling>(path);
  const unresolved = billing.data?.unresolved;
  const current = billing.data?.current;
  if (unresolved) return <ResolvePeriodSheet path={`${path}/resolve`} onClose={onClose} />;
  if (current) return <ClosePeriodSheet path={`${path}/close`} period={current} meters={current.meters} onClose={onClose} />;
  return (
    <FormSheet title={t.closePeriod} onClose={onClose}>
      <Query query={billing}>{() => <div className="muted">{t.noPeriod}</div>}</Query>
    </FormSheet>
  );
}

/** A home, laid out like a managed property: its terms, the period, then what is owed and what is to be closed. Each figure leads to its list. */
function RentalCard({ lease, rental }: { lease: Lease; rental: Rental | undefined }) {
  const navigate = useNavigate();
  const [closing, setClosing] = useState(false);
  const base = `/leases/${lease.id}`;
  const facts = [
    { label: t.rent, value: `${formatMoney(lease.currentRent)}${t.perMonth}` },
    { label: t.deposit, value: formatMoney(lease.depositAmount) },
    { label: t.startDate, value: formatDate(lease.startDate) },
    { label: t.endDate, value: formatDate(lease.endDate) },
    ...(rental
      ? [
          { label: t.floor, value: rental.floor },
          { label: t.area, value: `${rental.area} m²` },
        ]
      : []),
  ];
  const unpaid = rental?.unpaid;
  // One bill opens directly; otherwise the list.
  const bill = unpaid?.count === 1 && unpaid.next ? `${base}/invoices/${unpaid.next.invoiceId}` : `${base}/invoices`;
  return (
    <>
      <div className="card entity">
        <button type="button" className="entity-head" onClick={() => navigate(base)}>
          <span className="entity-avatar">
            <Ico name="zi-file" size={22} />
          </span>
          <span className="grow">
            <span className="entity-title">
              {lease.unitName} · {lease.propertyName}
            </span>
            <span className="entity-sub">{rental?.address}</span>
          </span>
          {lease.status === "active" ? <Ico name="zi-chevron-right" /> : <StatusBadge status={lease.status} />}
        </button>
        <dl className="lease-facts">
          {facts.map((fact) => (
            <div key={fact.label}>
              <dt>{fact.label}</dt>
              <dd>{fact.value}</dd>
            </div>
          ))}
        </dl>
        <Period period={rental?.period ?? null} />
        <div className="figures lease-figures">
          <button type="button" data-tone={unpaid?.overdue ? "danger" : undefined} onClick={() => navigate(bill)}>
            <b>{unpaid?.count ?? 0}</b>
            <span>{t.outstandingInvoices}</span>
            {unpaid?.next ? (
              <>
                <strong>{formatMoney(unpaid.amount)}</strong>
                <span>{dueLabel(unpaid.next.dueDate)}</span>
              </>
            ) : null}
          </button>
          <button type="button" data-tone={rental?.periodsToClose ? "warning" : undefined} onClick={() => navigate(`${base}/billing-periods`)}>
            <b>{rental?.periodsToClose ?? 0}</b>
            <span>{t.periodsToClose}</span>
          </button>
        </div>
        {rental?.awaitingAmount ? (
          <div className="lease-awaiting">
            <Ico name="zi-clock-1" />
            <span className="grow">{t.unconfirmedPayments}</span>
            <b>{formatMoney(rental.awaitingAmount)}</b>
          </div>
        ) : null}
        {rental?.periodsToClose ? (
          <button type="button" className="lease-close" onClick={() => setClosing(true)}>
            <Ico name="zi-calendar" size={18} />
            {t.closePeriod}
          </button>
        ) : null}
      </div>
      {/* Outside the card, whose button styles would reach into the sheet. */}
      {closing ? <CloseDuePeriod leaseId={lease.id} onClose={() => setClosing(false)} /> : null}
    </>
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
