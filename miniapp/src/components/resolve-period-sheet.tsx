import { useState } from "react";
import { planResolve } from "@billing/close";
import { Button } from "zmp-ui";
import { formatDate, formatMoney } from "@/lib/format";
import { useGet, useSend } from "@/lib/hooks";
import { errorText, invoiceTitle, t } from "@/lib/i18n";
import type { ResolveForm } from "@/lib/types";
import { Field, FormSheet, NumberInput, Query } from "@/components/ui";

/**
 * Finish an ended period: the missing meter readings, then the invoice, then confirm.
 * `path` = the resolve endpoint. The invoice is shown as it will be issued, as when closing a period.
 */
export function ResolvePeriodSheet({ path, onClose }: { path: string; onClose: () => void }) {
  const info = useGet<ResolveForm>(path);
  return (
    <FormSheet title={t.resolveTitle} onClose={onClose}>
      <Query query={info}>{(data) => <ResolveFields path={path} info={data} onClose={onClose} />}</Query>
    </FormSheet>
  );
}

function ResolveFields({ path, info, onClose }: { path: string; info: ResolveForm; onClose: () => void }) {
  const [values, setValues] = useState<Record<string, string>>({});
  const save = useSend<object>("POST", path, { done: t.periodClosed, onSuccess: onClose });

  const wanted = info.meters.filter((m) => m.closingValue === null);
  const complete = wanted.every((m) => values[m.meterId] && Number(values[m.meterId]) >= (m.openingValue ?? 0));
  const readings = wanted.map((m) => ({ meterId: m.meterId, value: Number(values[m.meterId]) }));
  const invoice = complete ? planResolve(info, Object.fromEntries(readings.map((r) => [r.meterId, r.value]))) : null;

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
        ) : !invoice.lines.length ? (
          <div className="muted">{t.nothingToInvoice}</div>
        ) : (
          <>
            {invoice.lines.map((item, i) => (
              <div key={i} className="row-between">
                <span>{invoiceTitle(item.title)}</span>
                <span>{formatMoney(item.amount)}</span>
              </div>
            ))}
            <div className="row-between total">
              <span>{t.total}</span>
              <span>{formatMoney(invoice.total)}</span>
            </div>
          </>
        )}
      </div>

      <Button fullWidth loading={save.isPending} disabled={!invoice || !!invoice.error} onClick={() => save.mutate({ readings })}>
        {t.resolveSubmit}
      </Button>
    </>
  );
}
