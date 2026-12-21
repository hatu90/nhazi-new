import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Header, List, Page } from "zmp-ui";
import { formatDate, formatDateTime, formatMoney, todayIso } from "@/lib/format";
import { useGet } from "@/lib/hooks";
import { invoiceTitle, t } from "@/lib/i18n";
import type { Invoice, LeaseDetail, MyBilling, Paginated, RequestSummary } from "@/lib/types";
import { ClosePeriodSheet } from "@/components/close-period-sheet";
import { TONES } from "@/components/handovers";
import { InvoiceRow } from "@/components/invoice-row";
import { InvoiceSheet } from "@/components/invoice-view";
import { NewRequestSheet } from "@/components/new-request-sheet";
import { RequestSheet } from "@/components/request-view";
import { ResolvePeriodSheet } from "@/components/resolve-period-sheet";
import { Badge, Facts, Ico, ListGroup, Query, Section, StatusBadge, wrapped } from "@/components/ui";

const chevron = <Ico name="zi-chevron-right" />;

/** A status badge and the chevron of a row that opens something. */
const opens = (status: string) => (
  <span className="row">
    <StatusBadge status={status} />
    {chevron}
  </span>
);

const Nothing = ({ text }: { text: string }) => <List.Item title={(<span className="muted">{text}</span>) as never} />;

const ViewAll = ({ to }: { to: string }) => {
  const navigate = useNavigate();
  return <List.Item title={(<span style={{ color: "var(--c-primary)" }}>{t.viewAll}</span>) as never} suffix={chevron} onClick={() => navigate(to)} />;
};

/** The invoices still to be paid. */
function Invoices({ leaseId }: { leaseId: string }) {
  const invoices = useGet<Paginated<Invoice>>(`/api/lease/${leaseId}/invoices?pageSize=100`);
  const [opened, setOpened] = useState<string | null>(null);
  return (
    <>
      <ListGroup title={t.invoices}>
        <Query query={invoices}>
          {({ items }) => {
            const unpaid = items.filter((i) => i.status === "pending" || i.status === "partial");
            return unpaid.length ? (
              <>
                {unpaid.map((i) => (
                  <InvoiceRow
                    key={i.id}
                    invoice={i}
                    detail={`${t.due} ${formatDate(i.dueDate)}`}
                    onClick={() => setOpened(i.id)}
                  />
                ))}
              </>
            ) : (
              <Nothing text={t.noUnpaidInvoices} />
            );
          }}
        </Query>
        <ViewAll to={`/leases/${leaseId}/invoices`} />
      </ListGroup>
      {opened ? <InvoiceSheet invoiceId={opened} onClose={() => setOpened(null)} /> : null}
    </>
  );
}

/** The requests still open. */
function Requests({ leaseId }: { leaseId: string }) {
  const requests = useGet<Paginated<RequestSummary>>(`/api/lease/${leaseId}/requests?pageSize=100`);
  const [opened, setOpened] = useState<string | null>(null);
  return (
    <>
      <ListGroup title={t.requests}>
        <Query query={requests}>
          {({ items }) => {
            const open = items.filter((r) => r.status === "open" || r.status === "in_progress");
            return open.length ? (
              <>
                {open.map((r) => (
                  <List.Item
                    key={r.id}
                    title={wrapped(r.title)}
                    subTitle={`${t.requestTypes[r.type]} · ${formatDateTime(r.createdAt)}`}
                    suffix={opens(r.status)}
                    onClick={() => setOpened(r.id)}
                  />
                ))}
              </>
            ) : (
              <Nothing text={t.noOpenRequests} />
            );
          }}
        </Query>
        <ViewAll to={`/leases/${leaseId}/requests`} />
      </ListGroup>
      {opened ? <RequestSheet requestId={opened} onClose={() => setOpened(null)} /> : null}
    </>
  );
}

function Tenants({ lease }: { lease: LeaseDetail }) {
  // An ended lease lists everyone who lived there; a running one only those still on it.
  const people = lease.members.filter((m) => lease.status === "ended" || !m.leftAt || m.leftAt > todayIso());
  return (
    <ListGroup title={t.tenants}>
      {people.length ? (
        people.map((p) => <List.Item key={p.id} title={wrapped(p.name)} subTitle={[p.yearOfBirth, p.phoneNumber].filter(Boolean).join(" · ")} />)
      ) : (
        <Nothing text={t.none} />
      )}
    </ListGroup>
  );
}

/** The services billed with the lease; a metered one shows the reading the running period opened with. */
function Services({ lease, billing }: { lease: LeaseDetail; billing: MyBilling | undefined }) {
  const today = todayIso();
  const services = lease.subscriptions.filter((s) => !s.endDate || s.endDate > today);
  const opening = new Map(billing?.current?.meters.map((m) => [m.meterId, m.openingValue]));
  return (
    <ListGroup title={t.services}>
      {services.length ? (
        services.map((s) => {
          const reading = s.meterId ? opening.get(s.meterId) : undefined;
          return (
            <List.Item
              key={s.id}
              title={wrapped(s.usageBase === "device" ? `${s.serviceName} × ${s.quantity}` : s.serviceName)}
              subTitle={reading !== undefined ? `${t.openingReading}: ${reading}` : (s.usageBase === "member" && s.details) || t.usageBases[s.usageBase]}
            />
          );
        })
      ) : (
        <Nothing text={t.none} />
      )}
    </ListGroup>
  );
}

function Handovers({ lease }: { lease: LeaseDetail }) {
  return (
    <ListGroup title={t.handoverItems}>
      {lease.handovers.length ? (
        lease.handovers.map((h) => (
          <List.Item
            key={h.id}
            title={wrapped(`${h.itemName} × ${h.quantity}`)}
            subTitle={h.description ?? undefined}
            suffix={<Badge tone={TONES[h.condition]}>{t.conditions[h.condition]}</Badge>}
          />
        ))
      ) : (
        <Nothing text={t.noHandovers} />
      )}
    </ListGroup>
  );
}

/** The running period and any older one still waiting for its readings, which has to be done first. */
function BillingPeriods({ path, lease, billing }: { path: string; lease: LeaseDetail; billing: ReturnType<typeof useGet<MyBilling>> }) {
  const [closing, setClosing] = useState(false);
  const [resolving, setResolving] = useState(false);
  const current = billing.data?.current;
  const unresolved = billing.data?.unresolved;
  const canClose = lease.status === "active" && !unresolved;
  return (
    <>
      <ListGroup title={t.billingPeriod}>
        <Query query={billing}>
          {() => (
            <>
              {unresolved ? (
                <List.Item
                  title={`${formatDate(unresolved.startDate)} → ${formatDate(unresolved.endDate)}`}
                  subTitle={t.addReadings}
                  suffix={opens("unresolved")}
                  onClick={() => setResolving(true)}
                />
              ) : null}
              {current ? (
                <List.Item
                  title={`${formatDate(current.startDate)} → ${formatDate(current.endDate)}`}
                  subTitle={`${t.rent}: ${formatMoney(current.rentAmount)}${canClose ? ` · ${t.closePeriod}` : ""}`}
                  suffix={canClose ? opens("active") : <StatusBadge status="active" />}
                  onClick={canClose ? () => setClosing(true) : undefined}
                />
              ) : (
                <Nothing text={t.noPeriod} />
              )}
            </>
          )}
        </Query>
        <ViewAll to={`/leases/${lease.id}/billing-periods`} />
      </ListGroup>
      {resolving ? <ResolvePeriodSheet path={`${path}/billing/resolve`} onClose={() => setResolving(false)} /> : null}
      {closing && current ? <ClosePeriodSheet path={`${path}/billing/close`} period={current} meters={current.meters} onClose={() => setClosing(false)} /> : null}
    </>
  );
}

/** A tenant cannot end a lease themselves: they ask the landlord to. */
function EndRequest() {
  const [asking, setAsking] = useState(false);
  return (
    <>
      <ListGroup>
        <List.Item
          title={(<span className="error">{t.requestEndLease}</span>) as never}
          subTitle={t.requestEndLeaseHint}
          suffix={chevron}
          onClick={() => setAsking(true)}
        />
      </ListGroup>
      {asking ? <NewRequestSheet preset="close_lease" onClose={() => setAsking(false)} /> : null}
    </>
  );
}

/** The tenant's side of a lease. The landlord's is `ManageLeasePage`. */
export default function TenantLeasePage() {
  const { leaseId = "" } = useParams();
  const path = `/api/lease/${leaseId}`;
  const lease = useGet<LeaseDetail>(path);
  const billing = useGet<MyBilling>(`${path}/billing`);

  return (
    <Page className="page-bg">
      <Header title={t.lease} />
      <Query query={lease}>
        {(l) => (
          <>
            <Section title={`${l.propertyName} · ${l.unitName}`} action={<StatusBadge status={l.status} />}>
              <Facts
                rows={[
                  [t.term, `${formatDate(l.startDate)} → ${l.terminatedAt || l.endDate ? formatDate(l.terminatedAt ?? l.endDate) : t.openEnded}`],
                  [t.rent, `${formatMoney(l.currentRent)}${t.perMonth}`],
                  [t.deposit, formatMoney(l.depositAmount)],
                ]}
              />
            </Section>
            <Invoices leaseId={leaseId} />
            <Requests leaseId={leaseId} />
            <Tenants lease={l} />
            <Services lease={l} billing={billing.data} />
            <Handovers lease={l} />
            <BillingPeriods path={path} lease={l} billing={billing} />
            {l.status === "active" || l.status === "upcoming" ? <EndRequest /> : null}
          </>
        )}
      </Query>
    </Page>
  );
}
