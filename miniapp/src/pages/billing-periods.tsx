import { useState } from "react";
import { useParams } from "react-router-dom";
import { Header, List, Page } from "zmp-ui";
import { formatDate, formatMoney } from "@/lib/format";
import { useGet } from "@/lib/hooks";
import { t } from "@/lib/i18n";
import type { BillingPeriod, LeaseDetail, MyBilling } from "@/lib/types";
import { ClosePeriodSheet } from "@/components/close-period-sheet";
import { PagedList } from "@/components/paged-list";
import { ResolvePeriodSheet } from "@/components/resolve-period-sheet";
import { Ico, StatusBadge } from "@/components/ui";

/** Every billing period of the tenant's lease, newest first. The one to act on opens its sheet. */
export default function BillingPeriodsPage() {
  const { leaseId } = useParams();
  const path = `/api/lease/${leaseId}`;
  const lease = useGet<LeaseDetail>(path);
  const billing = useGet<MyBilling>(`${path}/billing`);
  const [sheet, setSheet] = useState<"close" | "resolve" | null>(null);
  const current = billing.data?.current;
  const unresolved = billing.data?.unresolved;

  /** Same rules as the lease page: only the oldest unresolved period, and the running one once none is left. */
  const actionOf = (period: BillingPeriod) => {
    if (period.id === unresolved?.id) return "resolve";
    if (period.id === current?.id && !unresolved && lease.data?.status === "active") return "close";
    return null;
  };

  return (
    <Page className="page-bg">
      <Header title={t.billingPeriod} />
      <PagedList<BillingPeriod> path={`${path}/billing-periods`} empty={t.noPeriods} groups={{ of: () => "" }}>
        {(period) => {
          const action = actionOf(period);
          const hint = action === "resolve" ? t.addReadings : action === "close" ? t.closePeriod : null;
          return (
            <List.Item
              key={period.id}
              title={`${formatDate(period.startDate)} → ${formatDate(period.endDate)}`}
              subTitle={[`${t.rent}: ${formatMoney(period.rentAmount)}`, hint].filter(Boolean).join(" · ")}
              suffix={
                <span className="row">
                  <StatusBadge status={period.status} />
                  {action ? <Ico name="zi-chevron-right" /> : null}
                </span>
              }
              onClick={action ? () => setSheet(action) : undefined}
            />
          );
        }}
      </PagedList>
      {sheet === "resolve" ? <ResolvePeriodSheet path={`${path}/billing/resolve`} onClose={() => setSheet(null)} /> : null}
      {sheet === "close" && current ? <ClosePeriodSheet path={`${path}/billing/close`} period={current} meters={current.meters} onClose={() => setSheet(null)} /> : null}
    </Page>
  );
}
