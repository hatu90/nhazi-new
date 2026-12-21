import { useState } from "react";
import { Button } from "zmp-ui";
import { monthEnd } from "@/lib/format";
import { useSend } from "@/lib/hooks";
import { t } from "@/lib/i18n";
import type { ManagedLease } from "@/lib/types";
import { Confirm, DateInput, Field, Section } from "@/components/ui";

/**
 * What only a draft has: where the first period ends, and starting it.
 */
export function DraftLease({ path, lease }: { path: string; lease: ManagedLease }) {
  const [periodEnd, setPeriodEnd] = useState(lease.firstPeriodEnd ?? monthEnd(lease.startDate));
  const [asking, setAsking] = useState(false);
  const start = useSend<object>("POST", `${path}/start`, { done: t.leaseStarted });
  return (
    <>
      <Section title={t.currentPeriod}>
        <div className="card card-body form">
          <Field label={t.firstPeriodEnd}>
            <DateInput value={periodEnd} onChange={setPeriodEnd} />
          </Field>
        </div>
        <p className="muted">{t.startHint}</p>
      </Section>

      <div className="bar">
        <Button fullWidth loading={start.isPending} disabled={!periodEnd || periodEnd < lease.startDate} onClick={() => setAsking(true)}>
          {t.startLease}
        </Button>
      </div>
      {asking ? <Confirm title={`${t.startLease}?`} onConfirm={() => start.mutate({ periodEnd })} onClose={() => setAsking(false)} /> : null}
    </>
  );
}
