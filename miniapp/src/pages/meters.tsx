import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Button, Header, Input, List, Page } from "zmp-ui";
import { todayIso } from "@/lib/format";
import { useAll, useGet, useRole, useSend } from "@/lib/hooks";
import { t } from "@/lib/i18n";
import type { ManagedProperty, Meter, Service } from "@/lib/types";
import { Badge, Chips, Confirm, Empty, FormSheet, Ico, ListGroup, Query, Section, wrapped } from "@/components/ui";

/** The server takes at most this many at once. */
const BULK_MAX = 200;

type Unit = ManagedProperty["units"][number];
type Slot = { unit: Unit; service: Service; meter?: Meter };

const meterName = ({ unit, service }: Slot) => `${service.name} ${unit.name}`.slice(0, 100);

function InstallSheet({ path, slot, onClose }: { path: string; slot: Slot; onClose: () => void }) {
  const [name, setName] = useState(meterName(slot));
  const [serial, setSerial] = useState("");
  const save = useSend<object>("POST", path, { done: t.saved, onSuccess: onClose });
  return (
    <FormSheet title={`${t.setUpMeter} · ${slot.unit.name}`} onClose={onClose}>
      <Input label={t.meterName} value={name} maxLength={100} onChange={(event) => setName(event.target.value)} />
      <Input label={t.serialNumber} value={serial} maxLength={100} onChange={(event) => setSerial(event.target.value)} />
      <Button
        fullWidth
        loading={save.isPending}
        disabled={!name.trim()}
        onClick={() => save.mutate({ unitId: slot.unit.id, serviceId: slot.service.id, name: name.trim(), serialNumber: serial.trim() || undefined })}
      >
        {t.save}
      </Button>
    </FormSheet>
  );
}

/** Changes a meter's details, or takes it out of service (its readings are kept). */
function EditSheet({ path, meter, onClose }: { path: string; meter: Meter; onClose: () => void }) {
  const [name, setName] = useState(meter.name);
  const [serial, setSerial] = useState(meter.serialNumber ?? "");
  const [removing, setRemoving] = useState(false);
  const save = useSend<object>("PATCH", path, { done: t.saved, onSuccess: onClose });
  const remove = useSend<object>("PATCH", path, { done: t.removed, onSuccess: onClose });
  return (
    <FormSheet title={`${meter.unitName} · ${meter.serviceName}`} onClose={onClose}>
      <Input label={t.meterName} value={name} maxLength={100} onChange={(event) => setName(event.target.value)} />
      <Input label={t.serialNumber} value={serial} maxLength={100} onChange={(event) => setSerial(event.target.value)} />
      <Button fullWidth loading={save.isPending} disabled={!name.trim()} onClick={() => save.mutate({ name: name.trim(), serialNumber: serial.trim() || null })}>
        {t.save}
      </Button>
      <Button fullWidth variant="tertiary" loading={remove.isPending} onClick={() => setRemoving(true)}>
        {t.removeMeter}
      </Button>
      {removing ? <Confirm title={`${t.removeMeter} ${meter.name}?`} onConfirm={() => remove.mutate({ removedAt: todayIso() })} onClose={() => setRemoving(false)} /> : null}
    </FormSheet>
  );
}

/** Every unit against every metered service, so a meter that was never set up shows. */
export default function MetersPage() {
  const { propertyId = "" } = useParams();
  const navigate = useNavigate();
  const { canManage } = useRole(propertyId);
  const base = `/api/admin/properties/${propertyId}`;
  const property = useGet<ManagedProperty>(base);
  const services = useAll<Service>(`${base}/services`);
  const meters = useAll<Meter>(`${base}/meters?inService=true`);
  const [view, setView] = useState<"all" | "missing">("all");
  const [editing, setEditing] = useState<Meter | null>(null);
  const [installing, setInstalling] = useState<Slot | null>(null);
  const [confirming, setConfirming] = useState(false);
  const bulk = useSend<object>("POST", `${base}/meters/bulk`, { done: t.saved });

  const metered = services.data?.filter((service) => service.usageBase === "meter") ?? [];
  const units = [...(property.data?.units ?? [])].sort((a, b) => a.floor - b.floor || a.name.localeCompare(b.name, undefined, { numeric: true }));
  const loaded = Boolean(property.data && services.data && meters.data);
  const groups = units.map((unit) => ({
    unit,
    // A unit may have several meters of one service; a service with none is one empty slot.
    slots: metered.flatMap((service): Slot[] => {
      const found = meters.data?.filter((meter) => meter.unitId === unit.id && meter.serviceId === service.id) ?? [];
      return found.length ? found.map((meter) => ({ unit, service, meter })) : [{ unit, service }];
    }),
  }));
  const missing = loaded ? groups.flatMap((group) => group.slots.filter((slot) => !slot.meter)) : [];
  const shown = groups.map((g) => ({ ...g, slots: view === "missing" ? g.slots.filter((slot) => !slot.meter) : g.slots })).filter((g) => g.slots.length);
  const batch = missing.slice(0, BULK_MAX);

  return (
    <Page className="page-bg with-bar">
      <Header title={t.meterList} />
      <Query query={property}>
        {() => (
          <Query query={services}>
            {() => (
              <Query query={meters}>
                {() =>
                  !metered.length ? (
                    <Empty icon="zi-clock-1" text={t.noMeteredServices}>
                      <div className="center">
                        <Button size="small" variant="secondary" onClick={() => navigate(`/manage/${propertyId}/services`)}>
                          {t.services}
                        </Button>
                      </div>
                    </Empty>
                  ) : !units.length ? (
                    <Empty icon="zi-home" text={t.noUnits} />
                  ) : (
                    <>
                      <Section>
                        <Chips value={view} options={{ all: t.allCategories, missing: `${t.notSetUp} (${missing.length})` }} onChange={setView} />
                      </Section>
                      {shown.map(({ unit, slots }) => (
                        <ListGroup key={unit.id} title={unit.name}>
                          {slots.map((slot) => (
                            <List.Item
                              key={slot.meter?.id ?? slot.service.id}
                              title={wrapped(slot.service.name)}
                              subTitle={slot.meter ? [slot.meter.name, slot.meter.serialNumber].filter(Boolean).join(" · ") : undefined}
                              suffix={
                                <span className="row">
                                  {slot.meter ? null : <Badge tone="warning">{t.notSetUp}</Badge>}
                                  {canManage ? <Ico name="zi-chevron-right" /> : null}
                                </span>
                              }
                              onClick={canManage ? () => (slot.meter ? setEditing(slot.meter) : setInstalling(slot)) : undefined}
                            />
                          ))}
                        </ListGroup>
                      ))}
                      {!shown.length ? <Empty icon="zi-check-circle" text={t.allSetUp} /> : null}
                    </>
                  )
                }
              </Query>
            )}
          </Query>
        )}
      </Query>

      {canManage && batch.length ? (
        <div className="bar">
          <Button fullWidth loading={bulk.isPending} onClick={() => setConfirming(true)}>
            {`${t.setUpAll} (${batch.length})`}
          </Button>
        </div>
      ) : null}
      {confirming ? (
        <Confirm
          title={`${t.setUpAll} (${batch.length})?`}
          onConfirm={() => bulk.mutate({ items: batch.map((slot) => ({ unitId: slot.unit.id, serviceId: slot.service.id, name: meterName(slot) })) })}
          onClose={() => setConfirming(false)}
        />
      ) : null}
      {installing ? <InstallSheet path={`${base}/meters`} slot={installing} onClose={() => setInstalling(null)} /> : null}
      {editing ? <EditSheet path={`${base}/meters/${editing.id}`} meter={editing} onClose={() => setEditing(null)} /> : null}
    </Page>
  );
}
