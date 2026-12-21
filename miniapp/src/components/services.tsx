import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "zmp-ui";
import { formatDate, todayIso } from "@/lib/format";
import { useAll, useGet, useSend } from "@/lib/hooks";
import { t } from "@/lib/i18n";
import type { ManagedLease, Meter, Paginated, Reading, Service, Subscription } from "@/lib/types";
import { Badge, Chips, Empty, Field, FormSheet, Ico, NumberInput, Query, Section } from "@/components/ui";

/** The lease's subscription to a service, unless it has ended. */
const current = (lease: ManagedLease, serviceId: string) => lease.subscriptions.find((s) => s.serviceId === serviceId && (!s.endDate || s.endDate > todayIso()));

const readingsPath = (propertyId: string, meterId: string) => `/api/admin/properties/${propertyId}/meters/${meterId}/readings`;
/** The latest stored reading up to a date: for a draft, the one the lease would open from. */
const useOpening = (propertyId: string, meterId: string, on: string) => useGet<Paginated<Reading>>(`${readingsPath(propertyId, meterId)}?to=${on}&pageSize=1`).data;

/** Records a meter value, saved at once. On a draft it is the opening reading, which starting the lease picks up. */
function ReadingForm({ propertyId, meterId, lease, onDone }: { propertyId: string; meterId: string; lease: ManagedLease; onDone: () => void }) {
  const draft = lease.status === "draft";
  // A reading dated after the start would not open the lease, so a draft that began earlier is read as of then.
  const backdated = draft && lease.startDate < todayIso();
  const path = readingsPath(propertyId, meterId);
  const stored = useOpening(propertyId, meterId, draft ? lease.startDate : todayIso())?.items[0];
  const latest = useGet<Paginated<Reading>>(`${path}?pageSize=1`).data?.items[0];
  const [value, setValue] = useState("");
  const save = useSend<object>("POST", path, { done: t.readingSaved, onSuccess: onDone });
  const low = value !== "" && latest !== undefined && Number(value) < latest.value;
  return (
    <>
      <Field label={draft ? t.openingReading : t.newReading} hint={stored ? `${stored.value} · ${formatDate(stored.readOn)}` : t.noReadings}>
        <NumberInput decimal value={value} onChange={setValue} />
        {low ? <span className="error">{t.lowerReading(latest.value)}</span> : null}
      </Field>
      <Button
        fullWidth
        loading={save.isPending}
        disabled={value === "" || Number.isNaN(Number(value)) || low}
        onClick={() => save.mutate({ readAt: (backdated ? new Date(`${lease.startDate}T00:00:00`) : new Date()).toISOString(), value: Number(value) })}
      >
        {t.save}
      </Button>
    </>
  );
}

/**
 * One service of the property on this lease: subscribe to it, or record a reading, change or end it. On a started lease
 * the server bills from the day of subscribing, and a service is ended rather than removed, so its history stays.
 */
function ServiceSheet({ propertyId, path, lease, service, onClose }: { propertyId: string; path: string; lease: ManagedLease; service: Service; onClose: () => void }) {
  const navigate = useNavigate();
  const subscription = current(lease, service.id);
  const draft = lease.status === "draft";
  // Services of a draft begin with the lease, not on the day they are typed in.
  const from = draft || lease.startDate > todayIso() ? lease.startDate : todayIso();
  const metered = service.usageBase === "meter";
  const device = service.usageBase === "device";
  const meters = useGet<Paginated<Meter>>(`/api/admin/properties/${propertyId}/meters?inService=true&unitId=${lease.unitId}&pageSize=100`);
  const unitMeters = (meters.data?.items ?? []).filter((m) => m.serviceId === service.id);
  const [pickedMeter, setPickedMeter] = useState("");
  const meterId = pickedMeter || (unitMeters[0]?.id ?? "");
  const [quantity, setQuantity] = useState(String(subscription?.quantity ?? 1));
  const count = Number(quantity);
  // Per-person services are billed for the people registered here: their number, and their names as the details.
  const perPerson = service.usageBase === "member";
  const [chosen, setChosen] = useState<string[]>(() => {
    const noted = subscription?.details?.split(", ");
    return lease.members.filter((m) => !noted || noted.includes(m.name)).map((m) => m.id);
  });
  const details = perPerson ? lease.members.filter((m) => chosen.includes(m.id)).map((m) => m.name).join(", ").slice(0, 500) : undefined;
  const registered = lease.members.filter((m) => chosen.includes(m.id)).length;
  const nobody = perPerson && !registered;
  // Joining a running period needs the meter's value on that day.
  const onDay = useGet<Paginated<Reading>>(`${readingsPath(propertyId, meterId)}?from=${from}&to=${from}&pageSize=1`, !draft && !subscription && metered && !!meterId).data;
  const [reading, setReading] = useState("");
  const needsReading = !draft && !subscription && metered && !onDay?.items.length;
  const add = useSend<object>("POST", `${path}/subscriptions`, { done: t.saved, onSuccess: metered && draft ? undefined : onClose });
  const change = useSend<object>("PATCH", `${path}/subscriptions/${subscription?.id}`, { done: t.saved, onSuccess: onClose });
  const remove = useSend("DELETE", `${path}/subscriptions/${subscription?.id}`, { done: t.removed, onSuccess: onClose });
  // Not yet begun: nothing to keep.
  const ends = !draft && !!subscription && subscription.startDate <= todayIso();

  return (
    <FormSheet title={service.name} onClose={onClose}>
      {!subscription && metered && unitMeters.length > 1 ? <Chips value={meterId} options={Object.fromEntries(unitMeters.map((m) => [m.id, m.name]))} onChange={setPickedMeter} /> : null}
      {!subscription && metered && meters.data && !unitMeters.length ? (
        <>
          <span className="muted">{t.noMeterForService}</span>
          <Button fullWidth variant="secondary" onClick={() => navigate(`/manage/${propertyId}/meters`)}>
            {t.setUpMeter}
          </Button>
        </>
      ) : null}
      {device ? (
        <Field label={t.quantity}>
          <NumberInput value={quantity} onChange={(value) => setQuantity(value.slice(0, 3))} />
        </Field>
      ) : null}
      {perPerson ? (
        <div className="field">
          <span className="field-label">{t.tenants}</span>
          {lease.members.length ? (
            <div className="wrap">
              {lease.members.map((m) => {
                const on = chosen.includes(m.id);
                return (
                  <button key={m.id} type="button" className="chip" aria-pressed={on} data-active={on} onClick={() => setChosen((all) => (on ? all.filter((id) => id !== m.id) : [...all, m.id]))}>
                    {m.name}
                  </button>
                );
              })}
            </div>
          ) : (
            <span className="muted">{t.addTenantFirst}</span>
          )}
        </div>
      ) : null}
      {subscription?.meterId ? <ReadingForm propertyId={propertyId} meterId={subscription.meterId} lease={lease} onDone={onClose} /> : null}
      {needsReading ? (
        <Field label={t.openingReading}>
          <NumberInput decimal value={reading} onChange={setReading} />
        </Field>
      ) : null}
      {!draft && !subscription ? <span className="muted">{t.billsFromToday}</span> : null}
      {!subscription ? (
        <Button
          fullWidth
          loading={add.isPending}
          disabled={nobody || (metered && !meterId) || (needsReading && (reading === "" || Number.isNaN(Number(reading)))) || (device && !(count >= 1 && count <= 100))}
          onClick={() => add.mutate({ serviceId: service.id, startDate: from, reading: needsReading ? Number(reading) : undefined, meterId: metered ? meterId : undefined, quantity: device ? count : perPerson ? registered : 1, details })}
        >
          {t.addService}
        </Button>
      ) : (
        <>
          {device ? (
            <Button fullWidth loading={change.isPending} disabled={!(count >= 1 && count <= 100)} onClick={() => change.mutate({ quantity: count })}>
              {t.save}
            </Button>
          ) : null}
          {perPerson ? (
            <Button fullWidth loading={change.isPending} disabled={nobody} onClick={() => change.mutate({ quantity: registered, details })}>
              {t.save}
            </Button>
          ) : null}
          <Button
            fullWidth
            variant="tertiary"
            type="danger"
            loading={remove.isPending || change.isPending}
            onClick={() => (ends ? change.mutate({ endDate: todayIso() }) : remove.mutate())}
          >
            {ends ? t.endService : t.remove}
          </Button>
        </>
      )}
    </FormSheet>
  );
}

/** A service in the list: whether the lease has it and, for a metered one, its reading. Without `onClick` it only shows. */
function ServiceRow({ propertyId, lease, name, subscription, usageBase, onClick }: { propertyId: string; lease: ManagedLease; name: string; subscription?: Subscription; usageBase: Service["usageBase"]; onClick?: () => void }) {
  return (
    <button type="button" className="list-row" disabled={!onClick} onClick={onClick}>
      <span className="grow">
        <span className="title">
          {name}
          {subscription && usageBase === "device" ? ` × ${subscription.quantity}` : ""}
        </span>
        <span className="sub">
          {subscription?.meterId && onClick ? <ReadingText propertyId={propertyId} meterId={subscription.meterId} lease={lease} /> : (usageBase === "member" && subscription?.details) || t.usageBases[usageBase]}
        </span>
      </span>
      <Badge tone={subscription ? "success" : "neutral"}>{subscription ? t.subscribed : t.notSubscribed}</Badge>
      {onClick ? <Ico name="zi-chevron-right" /> : null}
    </button>
  );
}

function ReadingText({ propertyId, meterId, lease }: { propertyId: string; meterId: string; lease: ManagedLease }) {
  const draft = lease.status === "draft";
  const data = useOpening(propertyId, meterId, draft ? lease.startDate : todayIso());
  const stored = data?.items[0];
  if (!data) return null;
  return stored ? <>{`${draft ? t.openingReading : t.latestReading}: ${stored.value} · ${formatDate(stored.readOn)}`}</> : <span className="error">{t.noReadings}</span>;
}

/** Every service of the property, so that each can be subscribed to or edited. */
function EditableServices({ propertyId, path, lease }: { propertyId: string; path: string; lease: ManagedLease }) {
  const navigate = useNavigate();
  const services = useAll<Service>(`/api/admin/properties/${propertyId}/services`);
  const [opened, setOpened] = useState<Service | null>(null);
  return (
    <>
      <Query query={services}>
        {(all) =>
          all.length ? (
            <div className="card">
              {all.map((service) => (
                <ServiceRow key={service.id} propertyId={propertyId} lease={lease} name={service.name} usageBase={service.usageBase} subscription={current(lease, service.id)} onClick={() => setOpened(service)} />
              ))}
            </div>
          ) : (
            <div className="actions">
              <Button fullWidth variant="secondary" onClick={() => navigate(`/manage/${propertyId}/services`)}>
                {t.addService}
              </Button>
            </div>
          )
        }
      </Query>
      {opened ? <ServiceSheet propertyId={propertyId} path={path} lease={lease} service={opened} onClose={() => setOpened(null)} /> : null}
    </>
  );
}

/** The services billed with this lease. */
export function Services({ propertyId, path, lease, canEdit }: { propertyId: string; path: string; lease: ManagedLease; canEdit: boolean }) {
  return (
    <Section title={t.services}>
      {canEdit ? (
        <EditableServices propertyId={propertyId} path={path} lease={lease} />
      ) : lease.subscriptions.length ? (
        <div className="card">
          {lease.subscriptions.map((s) => (
            <ServiceRow key={s.id} propertyId={propertyId} lease={lease} name={s.serviceName} usageBase={s.usageBase} subscription={s} />
          ))}
        </div>
      ) : (
        <Empty text={t.none} />
      )}
    </Section>
  );
}
