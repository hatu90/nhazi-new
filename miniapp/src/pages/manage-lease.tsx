import { useParams } from "react-router-dom";
import { Header, Page } from "zmp-ui";
import { formatDate, formatMoney } from "@/lib/format";
import { useGet, useRole } from "@/lib/hooks";
import { t } from "@/lib/i18n";
import type { ManagedLease } from "@/lib/types";
import { CloseLease } from "@/components/close-lease";
import { DraftLease } from "@/components/draft-lease";
import { Handovers } from "@/components/handovers";
import { Services } from "@/components/services";
import { LeasePeriod } from "@/components/lease-period";
import { Tenants } from "@/components/tenants";
import { UnitMeters } from "@/components/unit-meters";
import { Empty, Facts, Query, Section, StatusBadge } from "@/components/ui";

/** The landlord's side of a lease. The tenant's is `TenantLeasePage`. */
export default function ManageLeasePage() {
  const { propertyId = "", leaseId = "" } = useParams();
  const { canManage, canField } = useRole(propertyId);
  const path = `/api/admin/properties/${propertyId}/leases/${leaseId}`;
  const lease = useGet<ManagedLease>(path);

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

            <Tenants path={path} lease={l} canEdit={canManage && l.status !== "ended"} />

            <Services propertyId={propertyId} path={path} lease={l} canEdit={canManage && l.status !== "ended"} />
            <Handovers propertyId={propertyId} leaseId={leaseId} handovers={l.handovers} canEdit={canManage && l.status !== "ended"} />

            {l.status === "draft" && canManage ? <DraftLease path={path} lease={l} /> : null}
            {l.status === "active" ? <LeasePeriod propertyId={propertyId} leaseId={leaseId} canClose={canManage} /> : null}
            {/* Those who may read meters but not change the lease's services. */}
            {l.status === "active" && !canManage ? <UnitMeters propertyId={propertyId} unitId={l.unitId} canRead={canField} /> : null}
            {canManage && l.status !== "ended" ? <CloseLease propertyId={propertyId} path={path} lease={l} /> : null}
          </>
        )}
      </Query>
    </Page>
  );
}
