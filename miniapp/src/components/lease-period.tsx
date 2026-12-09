import { useState } from "react";
import { Button, useSnackbar } from "zmp-ui";
import { api } from "@/lib/api";
import { formatDate, formatMoney, todayIso } from "@/lib/format";
import { useGet } from "@/lib/hooks";
import { errorText, t } from "@/lib/i18n";
import type { BillingPeriod, BillingPeriodDetail, Paginated } from "@/lib/types";
import { ClosePeriodSheet } from "@/components/close-period-sheet";
import { Badge, Empty, Facts, Query, Section } from "@/components/ui";

/** The lease's running billing period; closing it issues the invoice and opens the next. */
export function LeasePeriod({ propertyId, leaseId, canClose }: { propertyId: string; leaseId: string; canClose: boolean }) {
  const base = `/api/admin/properties/${propertyId}/billing-periods`;
  const periods = useGet<Paginated<BillingPeriod>>(`${base}?status=active&leaseId=${leaseId}`);
  const { openSnackbar } = useSnackbar();
  const [closing, setClosing] = useState<BillingPeriodDetail | null>(null);
  const [opening, setOpening] = useState(false);

  // The meters to read (and their opening values) come with the period's detail.
  const open = async (id: string) => {
    setOpening(true);
    try {
      setClosing(await api<BillingPeriodDetail>(`${base}/${id}`));
    } catch (error) {
      openSnackbar({ text: errorText(error), type: "error" });
    } finally {
      setOpening(false);
    }
  };

  return (
    <Query query={periods}>
      {({ items: [period] }) => (
        <Section title={t.currentPeriod} action={period && period.endDate <= todayIso() ? <Badge tone="warning">{t.periodDue}</Badge> : null}>
          {period ? (
            <>
              <Facts
                rows={[
                  [t.term, `${formatDate(period.startDate)} → ${formatDate(period.endDate)}`],
                  [t.rent, formatMoney(period.rentAmount)],
                ]}
              />
              {canClose ? (
                <div className="actions">
                  <Button fullWidth loading={opening} onClick={() => void open(period.id)}>
                    {t.closePeriod}
                  </Button>
                </div>
              ) : null}
            </>
          ) : (
            <Empty text={t.noPeriod} />
          )}
          {closing ? (
            <ClosePeriodSheet
              path={`${base}/${closing.id}/close`}
              period={closing}
              meters={closing.usages
                .filter((u) => u.usageBase === "meter" && u.meterId)
                .map((u) => ({ meterId: u.meterId!, serviceName: u.serviceName, openingValue: u.openingReading?.value ?? 0 }))}
              askNextEnd
              onClose={() => setClosing(null)}
            />
          ) : null}
        </Section>
      )}
    </Query>
  );
}
