import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "zmp-ui";
import { formatDate, formatMoney, todayIso } from "@/lib/format";
import { useGet, useSend } from "@/lib/hooks";
import { t } from "@/lib/i18n";
import type { BillingPeriod, BillingPeriodDetail, ManagedLease, Paginated } from "@/lib/types";
import { DateInput, Facts, Field, FormSheet, Ico, NumberInput, Query } from "@/components/ui";

type Meter = { meterId: string; serviceName: string; openingValue: number };

/** What closing sets off, spelled out before it is done. */
const Effects = ({ items }: { items: string[] }) => (
  <ul className="effects">
    {items.map((item) => (
      <li key={item}>{item}</li>
    ))}
  </ul>
);

/**
 * The last day and the closing meter readings, then a review of them: it cannot be undone. The server issues the
 * closing invoice and prepares the refund.
 */
function EndForm({ path, lease, period, meters, onDone }: { path: string; lease: ManagedLease; period?: BillingPeriod; meters: Meter[]; onDone: () => void }) {
  const today = todayIso();
  // Inside the period in question, and never before the lease begins.
  const latest = period && period.endDate < today ? period.endDate : today;
  const [terminatedAt, setTerminatedAt] = useState(latest < lease.startDate ? lease.startDate : latest);
  const [reason, setReason] = useState("");
  const [values, setValues] = useState<Record<string, string>>({});
  const [reviewing, setReviewing] = useState(false);
  const end = useSend<object>("POST", `${path}/close`, { done: t.leaseClosed, onSuccess: onDone });
  const complete = meters.every((m) => values[m.meterId] && Number(values[m.meterId]) >= m.openingValue);
  const used = (m: Meter) => +(Number(values[m.meterId]) - m.openingValue).toFixed(3);

  if (reviewing) {
    return (
      <>
        <Facts
          rows={[
            [t.endDate, formatDate(terminatedAt)],
            [t.deposit, formatMoney(lease.depositAmount)],
            ...meters.map((m): [string, string] => [m.serviceName, `${t.used}: ${used(m)}`]),
            ...(reason.trim() ? [[t.reason, reason.trim()] as [string, string]] : []),
          ]}
        />
        <Effects items={t.closeEffects} />
        <Button
          fullWidth
          type="danger"
          loading={end.isPending}
          onClick={() => end.mutate({ terminatedAt, reason: reason.trim() || undefined, readings: meters.map((m) => ({ meterId: m.meterId, value: Number(values[m.meterId]) })) })}
        >
          {t.closeLease}
        </Button>
        <Button fullWidth variant="tertiary" disabled={end.isPending} onClick={() => setReviewing(false)}>
          {t.back}
        </Button>
      </>
    );
  }
  return (
    <>
      <Field label={t.endDate}>
        <DateInput value={terminatedAt} onChange={setTerminatedAt} />
      </Field>
      {meters.map((m) => (
        <Field key={m.meterId} label={`${m.serviceName} · ${t.previous}: ${m.openingValue}`} hint={values[m.meterId] && used(m) >= 0 ? `${t.used}: ${used(m)}` : undefined}>
          <NumberInput decimal value={values[m.meterId] ?? ""} onChange={(value) => setValues((all) => ({ ...all, [m.meterId]: value }))} />
        </Field>
      ))}
      <Field label={t.reason}>
        <input className="input" value={reason} maxLength={1000} onChange={(event) => setReason(event.target.value)} />
      </Field>
      <Button fullWidth disabled={!complete || !terminatedAt || terminatedAt < lease.startDate} onClick={() => setReviewing(true)}>
        {t.review}
      </Button>
    </>
  );
}

/** Loads the running period, or else the last one, with the meters still to be read. */
function EndSheet({ propertyId, path, lease, onClose }: { propertyId: string; path: string; lease: ManagedLease; onClose: () => void }) {
  const base = `/api/admin/properties/${propertyId}/billing-periods`;
  const periods = useGet<Paginated<BillingPeriod>>(`${base}?leaseId=${lease.id}&pageSize=100`);
  const active = useGet<Paginated<BillingPeriod>>(`${base}?status=active&leaseId=${lease.id}`);
  const running = active.data?.items[0];
  const detail = useGet<BillingPeriodDetail>(`${base}/${running?.id}`, !!running);
  const last = [...(periods.data?.items ?? [])].sort((a, b) => b.endDate.localeCompare(a.endDate))[0];
  const form = (meters: Meter[]) => <EndForm path={path} lease={lease} period={running ?? last} meters={meters} onDone={onClose} />;
  return (
    <FormSheet title={t.closeLease} onClose={onClose}>
      <Query query={periods}>
        {() => (
          <Query query={active}>
            {() =>
              running ? (
                <Query query={detail}>
                  {(p) => form(p.usages.filter((u) => u.usageBase === "meter" && u.meterId).map((u) => ({ meterId: u.meterId!, serviceName: u.serviceName, openingValue: u.openingReading?.value ?? 0 })))}
                </Query>
              ) : (
                form([])
              )
            }
          </Query>
        )}
      </Query>
    </FormSheet>
  );
}

/** Closes a lease: a draft is simply thrown away, a started one is ended and settled. */
export function CloseLease({ propertyId, path, lease }: { propertyId: string; path: string; lease: ManagedLease }) {
  const navigate = useNavigate();
  const draft = lease.status === "draft";
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const discard = useSend("DELETE", path, { done: t.removed, onSuccess: () => navigate(`/manage/${propertyId}`, { replace: true }) });
  return (
    <div className="section">
      <div className="card">
        <button type="button" className="list-row danger-row" onClick={() => setOpen(true)}>
          <span className="danger-icon">
            <Ico name="zi-close-circle" size={22} />
          </span>
          <span className="grow">
            <span className="title">{t.closeLease}</span>
            <span className="sub">{draft ? t.closeDraftHint : t.closeLeaseHint}</span>
          </span>
          <Ico name="zi-chevron-right" />
        </button>
      </div>
      {open && draft ? (
        <FormSheet title={t.deleteDraft} onClose={close}>
          <Effects items={t.draftEffects} />
          <Button fullWidth type="danger" loading={discard.isPending} onClick={() => discard.mutate()}>
            {t.deleteDraft}
          </Button>
          <Button fullWidth variant="tertiary" onClick={close}>
            {t.back}
          </Button>
        </FormSheet>
      ) : null}
      {open && !draft ? <EndSheet propertyId={propertyId} path={path} lease={lease} onClose={close} /> : null}
    </div>
  );
}
