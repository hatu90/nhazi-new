import { useState } from "react";
import { planResolve } from "@billing/close";
import { Button } from "zmp-ui";
import { formatDate, formatMoney, todayIso } from "@/lib/format";
import { useGet, useSend } from "@/lib/hooks";
import { errorText, invoiceTitle, t } from "@/lib/i18n";
import type { ResolveForm } from "@/lib/types";
import { DateInput, Field, FormSheet, NumberInput, Query } from "@/components/ui";

/**
 * Finish an ended period: the missing meter readings, then the invoice, then confirm.
 * `path` = the resolve endpoint. `editable`: the landlord may change the due date and the amounts.
 */
export function ResolvePeriodSheet({ path, editable, onClose }: { path: string; editable?: boolean; onClose: () => void }) {
  const info = useGet<ResolveForm>(path);
  return (
    <FormSheet title={t.resolveTitle} onClose={onClose}>
      <Query query={info}>{(data) => <ResolveFields path={path} info={data} editable={editable} onClose={onClose} />}</Query>
    </FormSheet>
  );
}

function ResolveFields({ path, info, editable, onClose }: { path: string; info: ResolveForm; editable?: boolean; onClose: () => void }) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [amounts, setAmounts] = useState<Record<number, string>>({});
  const [dueDate, setDueDate] = useState(todayIso);
  const save = useSend<object>("POST", path, { done: t.periodClosed, onSuccess: onClose });

  const wanted = info.meters.filter((m) => m.closingValue === null);
  const complete = wanted.every((m) => values[m.meterId] && Number(values[m.meterId]) >= (m.openingValue ?? 0));
  const readings = wanted.map((m) => ({ meterId: m.meterId, value: Number(values[m.meterId]) }));
  const invoice = complete ? planResolve(info, Object.fromEntries(readings.map((r) => [r.meterId, r.value]))) : null;
  const items = invoice?.lines ?? [];
  const total = items.reduce((sum, item, i) => sum + (amounts[i] ? Number(amounts[i]) : item.amount), 0);
  const overrides = Object.fromEntries(items.flatMap((item, i) => (item.key && amounts[i] ? [[item.key, Number(amounts[i])]] : [])));

  return (
    <>
      <div className="muted">
        {formatDate(info.startDate)} → {formatDate(info.endDate)}
      </div>
      {info.meters.map((m) => {
        const label = m.openingValue === null ? m.serviceName : `${m.serviceName} · ${t.previous}: ${m.openingValue}`;
        const value = m.closingValue ?? (values[m.meterId] ? Number(values[m.meterId]) : null);
        const used = value !== null && m.openingValue !== null ? value - m.openingValue : null;
        const hint = used !== null && used >= 0 ? `${t.used}: ${+used.toFixed(3)}` : m.suggestedValue !== null ? `${t.onFile}: ${m.suggestedValue}` : undefined;
        return (
          <Field key={m.meterId} label={label} hint={hint}>
            {m.closingValue !== null ? (
              <b>{m.closingValue}</b>
            ) : (
              <NumberInput decimal value={values[m.meterId] ?? ""} onChange={(v) => setValues((all) => ({ ...all, [m.meterId]: v }))} />
            )}
          </Field>
        );
      })}

      <div className="preview">
        <div className="field-label">{t.invoicePreview}</div>
        {!invoice ? (
          <div className="muted">{t.enterReadings}</div>
        ) : invoice.error ? (
          <div className="error">{errorText(invoice.error)}</div>
        ) : !items.length ? (
          <div className="muted">{t.nothingToInvoice}</div>
        ) : (
          <>
            {items.map((item, i) =>
              editable ? (
                <Field key={i} label={invoiceTitle(item.title)} hint={`${t.suggestedAmount}: ${formatMoney(item.amount)}`}>
                  <NumberInput value={amounts[i] ?? ""} onChange={(v) => setAmounts((all) => ({ ...all, [i]: v }))} />
                </Field>
              ) : (
                <div key={i} className="row-between">
                  <span>{invoiceTitle(item.title)}</span>
                  <span>{formatMoney(item.amount)}</span>
                </div>
              ),
            )}
            <div className="row-between total">
              <span>{t.total}</span>
              <span>{formatMoney(total)}</span>
            </div>
          </>
        )}
      </div>
      {editable ? (
        <Field label={t.invoiceDue}>
          <DateInput value={dueDate} onChange={setDueDate} />
        </Field>
      ) : null}

      <Button fullWidth loading={save.isPending} disabled={!invoice || !!invoice.error || (editable && !dueDate)} onClick={() => save.mutate({ readings, ...(editable ? { dueDate, overrides } : {}) })}>
        {t.resolveSubmit}
      </Button>
    </>
  );
}
