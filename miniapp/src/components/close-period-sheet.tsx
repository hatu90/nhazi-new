import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "zmp-ui";
import { api } from "@/lib/api";
import { addDays, formatDate, formatMoney, monthEnd, todayIso } from "@/lib/format";
import { useSend } from "@/lib/hooks";
import { errorText, invoiceTitle, t } from "@/lib/i18n";
import type { InvoicePreview, MeterToRead } from "@/lib/types";
import { DateInput, Field, FormSheet, NumberInput } from "@/components/ui";

/**
 * Close the running billing period with the meter readings and open the next one, previewing the invoice first.
 * Shared by the tenant (the next period is a month) and the landlord (`askNextEnd`: they choose where it ends).
 */
export function ClosePeriodSheet({
  path,
  title,
  period,
  meters,
  askNextEnd,
  onClose,
}: {
  /** The close endpoint; `${path}/preview` computes the invoice without writing. */
  path: string;
  title?: string;
  period: { startDate: string; endDate: string };
  meters: MeterToRead[];
  askNextEnd?: boolean;
  onClose: () => void;
}) {
  const today = todayIso();
  const [endDate, setEndDate] = useState(period.endDate < today ? period.endDate : today);
  const [nextEnd, setNextEnd] = useState(() => monthEnd(addDays(endDate, 1)));
  const [values, setValues] = useState<Record<string, string>>({});
  const save = useSend<object>("POST", path, { done: t.periodClosed, onSuccess: onClose });

  const complete = meters.every((m) => values[m.meterId] && Number(values[m.meterId]) >= m.openingValue);
  const ready = complete && !!endDate && (!askNextEnd || !!nextEnd);
  const body = {
    endDate,
    readings: meters.map((m) => ({ meterId: m.meterId, value: Number(values[m.meterId]) })),
    ...(askNextEnd ? { next: { endDate: nextEnd } } : {}),
  };
  const preview = useQuery({
    queryKey: [`${path}/preview`, body],
    queryFn: () => api<InvoicePreview>(`${path}/preview`, { method: "POST", body }),
    enabled: ready,
    retry: false,
  });

  return (
    <FormSheet title={title ?? t.closePeriod} onClose={onClose}>
      <div className="muted">
        {formatDate(period.startDate)} → {formatDate(period.endDate)}
      </div>
      <Field label={t.lastDay}>
        <DateInput value={endDate} onChange={setEndDate} />
      </Field>
      {askNextEnd ? (
        <Field label={t.nextEnds}>
          <DateInput value={nextEnd} onChange={setNextEnd} />
        </Field>
      ) : null}
      {meters.map((m) => {
        const used = values[m.meterId] ? Number(values[m.meterId]) - m.openingValue : null;
        return (
          <Field
            key={m.meterId}
            label={`${m.serviceName} · ${t.previous}: ${m.openingValue}`}
            hint={used !== null && used >= 0 ? `${t.used}: ${+used.toFixed(3)}` : undefined}
          >
            <NumberInput decimal value={values[m.meterId] ?? ""} onChange={(value) => setValues((all) => ({ ...all, [m.meterId]: value }))} />
          </Field>
        );
      })}

      <div className="preview">
        <div className="field-label">{t.invoicePreview}</div>
        {!ready ? (
          <div className="muted">{t.enterReadings}</div>
        ) : preview.error ? (
          <div className="error">{errorText(preview.error)}</div>
        ) : !preview.data ? (
          <div className="muted">{t.calculating}</div>
        ) : !preview.data.items.length ? (
          <div className="muted">{t.nothingToInvoice}</div>
        ) : (
          <>
            {preview.data.items.map((item, i) => (
              <div key={i} className="row-between">
                <span>{invoiceTitle(item.title)}</span>
                <span>{formatMoney(item.amount)}</span>
              </div>
            ))}
            <div className="row-between total">
              <span>{t.total}</span>
              <span>{formatMoney(preview.data.total)}</span>
            </div>
          </>
        )}
      </div>

      <Button fullWidth loading={save.isPending} disabled={!ready || !preview.data} onClick={() => save.mutate(body)}>
        {t.closePeriod}
      </Button>
    </FormSheet>
  );
}
