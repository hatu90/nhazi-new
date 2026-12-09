import { useState } from "react";
import { useParams } from "react-router-dom";
import { Button, Header, Page } from "zmp-ui";
import { formatDate, formatMoney, monthEnd } from "@/lib/format";
import { useGet, useRole, useSend } from "@/lib/hooks";
import { t } from "@/lib/i18n";
import type { ManagedLease } from "@/lib/types";
import { Handovers } from "@/components/handovers";
import { LeasePeriod } from "@/components/lease-period";
import { UnitMeters } from "@/components/unit-meters";
import { Confirm, DateInput, Empty, Facts, Field, FormSheet, Query, Row, Section, StatusBadge } from "@/components/ui";

/** Starting opens the first billing period, issues the move-in invoice and tells the tenants, so it asks twice. */
function StartSheet({ path, lease, onClose }: { path: string; lease: ManagedLease; onClose: () => void }) {
  const [periodEnd, setPeriodEnd] = useState(lease.firstPeriodEnd ?? monthEnd(lease.startDate));
  const [asking, setAsking] = useState(false);
  const start = useSend<object>("POST", `${path}/start`, { done: t.leaseStarted, onSuccess: onClose });
  return (
    <FormSheet title={t.startLease} onClose={onClose}>
      <Field label={t.firstPeriodEnd}>
        <DateInput value={periodEnd} onChange={setPeriodEnd} />
      </Field>
      <span className="muted">{t.startHint}</span>
      <Button fullWidth loading={start.isPending} disabled={!periodEnd || periodEnd < lease.startDate} onClick={() => setAsking(true)}>
        {t.startLease}
      </Button>
      {asking ? <Confirm title={`${t.startLease}?`} onConfirm={() => start.mutate({ periodEnd })} onClose={() => setAsking(false)} /> : null}
    </FormSheet>
  );
}

/** The landlord's side of a lease. The tenant's is `LeasePage`. */
export default function ManageLeasePage() {
  const { propertyId = "", leaseId = "" } = useParams();
  const { canManage, canField } = useRole(propertyId);
  const path = `/api/admin/properties/${propertyId}/leases/${leaseId}`;
  const lease = useGet<ManagedLease>(path);
  const [starting, setStarting] = useState(false);

  return (
    <Page className="page-bg with-bar">
      <Header title={t.lease} />
      <Query query={lease}>
        {(l) => (
          <>
            <Section title={l.unitName} action={<StatusBadge status={l.status} />}>
              <Facts
                rows={[
                  [t.term, `${formatDate(l.startDate)} → ${l.terminatedAt || l.endDate ? formatDate(l.terminatedAt ?? l.endDate) : t.openEnded}`],
                  [t.rent, `${formatMoney(l.currentRent)}${t.perMonth}`],
                  [t.deposit, formatMoney(l.depositAmount)],
                ]}
              />
            </Section>

            <Section title={t.tenants}>
              {l.members.map((m) => (
                <Row key={m.id} title={m.name} detail={[m.yearOfBirth, m.phoneNumber].filter(Boolean).join(" · ")} />
              ))}
              {/* Tenants with an account who are not also listed among the people living there. */}
              {l.tenants
                .filter((tenant) => !l.members.some((m) => m.phoneNumber === tenant.phoneNumber))
                .map((tenant) => (
                  <Row key={tenant.accountId} title={tenant.displayName} detail={tenant.phoneNumber} />
                ))}
              {!l.members.length && !l.tenants.length ? <Empty icon="zi-user" text={t.none} /> : null}
              {l.pendingInvites.length ? (
                <p className="muted">
                  {t.awaitingInvite}: {l.pendingInvites.join(", ")}
                </p>
              ) : null}
            </Section>

            {l.status === "active" ? <LeasePeriod propertyId={propertyId} leaseId={leaseId} canClose={canManage} /> : null}
            <Handovers propertyId={propertyId} leaseId={leaseId} handovers={l.handovers} canEdit={canManage && l.status !== "ended"} />
            <UnitMeters propertyId={propertyId} unitId={l.unitId} canRead={canField} />

            {l.status === "draft" && canManage ? (
              <div className="bar">
                <Button fullWidth onClick={() => setStarting(true)}>
                  {t.startLease}
                </Button>
              </div>
            ) : null}
            {starting ? <StartSheet path={path} lease={l} onClose={() => setStarting(false)} /> : null}
          </>
        )}
      </Query>
    </Page>
  );
}
