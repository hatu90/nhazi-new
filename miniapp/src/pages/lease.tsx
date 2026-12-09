import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Button, Header, Page } from "zmp-ui";
import { formatDate, formatMoney } from "@/lib/format";
import { useGet } from "@/lib/hooks";
import { t } from "@/lib/i18n";
import type { Lease, MyBilling } from "@/lib/types";
import { ClosePeriodSheet } from "@/components/close-period-sheet";
import { Empty, Facts, Ico, Query, Row, Section, StatusBadge } from "@/components/ui";

export default function LeasePage() {
  const { leaseId } = useParams();
  const navigate = useNavigate();
  const path = `/api/lease/${leaseId}`;
  const lease = useGet<Lease>(path);
  const billing = useGet<MyBilling>(`${path}/billing`);
  const [closing, setClosing] = useState(false);
  const chevron = <Ico name="zi-chevron-right" />;
  const current = billing.data?.current;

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
            <Section>
              <Row title={t.invoices} trailing={chevron} onClick={() => navigate(`/leases/${leaseId}/invoices`)} />
              <Row title={t.requests} trailing={chevron} onClick={() => navigate(`/leases/${leaseId}/requests`)} />
            </Section>
            <Section title={t.currentPeriod}>
              <Query query={billing}>
                {({ current }) =>
                  current ? (
                    <>
                      <Facts
                        rows={[
                          [t.term, `${formatDate(current.startDate)} → ${formatDate(current.endDate)}`],
                          [t.rent, formatMoney(current.rentAmount)],
                          [t.services, current.services.map((s) => s.serviceName).join(", ") || t.none],
                        ]}
                      />
                      {l.status === "active" ? (
                        <div className="actions">
                          <Button fullWidth onClick={() => setClosing(true)}>
                            {t.closePeriod}
                          </Button>
                        </div>
                      ) : null}
                    </>
                  ) : (
                    <Empty text={t.noPeriod} />
                  )
                }
              </Query>
            </Section>
          </>
        )}
      </Query>
      {closing && current ? <ClosePeriodSheet path={`${path}/billing/close`} period={current} meters={current.meters} onClose={() => setClosing(false)} /> : null}
    </Page>
  );
}
