import { useState } from "react";
import { Button } from "zmp-ui";
import { formatDateTime, todayIso } from "@/lib/format";
import { useGet, useSend } from "@/lib/hooks";
import { t } from "@/lib/i18n";
import type { Meter, Paginated, Reading } from "@/lib/types";
import { DateInput, Empty, Field, FormSheet, Ico, NumberInput, Query, Row, Section } from "@/components/ui";

function ReadingSheet({ path, title, onClose }: { path: string; title: string; onClose: () => void }) {
  const recent = useGet<Paginated<Reading>>(`${path}?pageSize=5`);
  const [value, setValue] = useState("");
  const [readOn, setReadOn] = useState(todayIso());
  const [time, setTime] = useState(() => new Date().toTimeString().slice(0, 5));
  const save = useSend<object>("POST", path, { done: t.readingSaved, onSuccess: onClose });
  return (
    <FormSheet title={title} onClose={onClose}>
      <div>
        <div className="field-label">{t.recentReadings}</div>
        <Query query={recent}>
          {({ items }) =>
            items.length ? (
              <>
                {items.map((r) => (
                  <div key={r.id} className="row-between">
                    <span className="muted">{formatDateTime(r.readAt)}</span>
                    <span>{r.value}</span>
                  </div>
                ))}
              </>
            ) : (
              <div className="muted">{t.none}</div>
            )
          }
        </Query>
      </div>
      <Field label={t.newReading}>
        <NumberInput decimal value={value} onChange={setValue} />
      </Field>
      <Field label={t.readOn}>
        <DateInput value={readOn} onChange={setReadOn} />
      </Field>
      <Field label={t.readTime}>
        <DateInput type="time" value={time} onChange={setTime} />
      </Field>
      <Button
        fullWidth
        loading={save.isPending}
        disabled={value === "" || Number.isNaN(Number(value)) || !readOn || !time}
        onClick={() => save.mutate({ readAt: new Date(`${readOn}T${time}:00`).toISOString(), value: Number(value) })}
      >
        {t.save}
      </Button>
    </FormSheet>
  );
}

/** One unit's meters; tapping one records a reading. */
export function UnitMeters({ propertyId, unitId, canRead }: { propertyId: string; unitId: string; canRead: boolean }) {
  const base = `/api/admin/properties/${propertyId}/meters`;
  const meters = useGet<Paginated<Meter>>(`${base}?inService=true&unitId=${unitId}&pageSize=100`);
  const [meter, setMeter] = useState<Meter | null>(null);
  return (
    <Section title={t.meters}>
      <Query query={meters}>
        {({ items }) =>
          items.length ? (
            items.map((m) => (
              <Row
                key={m.id}
                title={m.serviceName}
                detail={[m.name, m.serialNumber].filter(Boolean).join(" · ")}
                trailing={canRead ? <Ico name="zi-chevron-right" /> : undefined}
                onClick={canRead ? () => setMeter(m) : undefined}
              />
            ))
          ) : (
            <Empty text={t.noMeters} />
          )
        }
      </Query>
      {meter ? <ReadingSheet path={`${base}/${meter.id}/readings`} title={`${meter.unitName} · ${meter.serviceName}`} onClose={() => setMeter(null)} /> : null}
    </Section>
  );
}
