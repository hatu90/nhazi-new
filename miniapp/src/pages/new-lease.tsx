import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Button, Header, Input, Page } from "zmp-ui";
import { formatMoney, todayIso } from "@/lib/format";
import { useGet, useRole, useSend } from "@/lib/hooks";
import { t } from "@/lib/i18n";
import type { AgreementTemplate, ManagedProperty, Paginated } from "@/lib/types";
import { UnitMeters } from "@/components/unit-meters";
import { Chips, DateInput, Field, NumberInput, Query, Section } from "@/components/ui";

type Person = { key: number; name: string; yearOfBirth: string; phone: string };
type Unit = ManagedProperty["units"][number];

const person = (key: number): Person => ({ key, name: "", yearOfBirth: "", phone: "" });

const complete = ({ name, yearOfBirth }: Person) => Boolean(name.trim()) && Number(yearOfBirth) >= 1900 && Number(yearOfBirth) <= new Date().getFullYear();

/** Creates a draft lease for an empty unit; it is started from the lease's screen. */
function LeaseForm({ propertyId, unit }: { propertyId: string; unit: Unit }) {
  const navigate = useNavigate();
  const base = `/api/admin/properties/${propertyId}`;
  const [startDate, setStartDate] = useState(todayIso());
  const [endDate, setEndDate] = useState("");
  const [rent, setRent] = useState(unit.rentPrice === null ? "" : String(unit.rentPrice));
  const [deposit, setDeposit] = useState("");
  const [people, setPeople] = useState<Person[]>([person(0)]);
  const templates = useGet<Paginated<AgreementTemplate>>(`${base}/agreement-templates?pageSize=100`);
  // Until one is picked, the property's default template applies. "" is no agreement.
  const [picked, setPicked] = useState<string>();
  const templateId = picked ?? templates.data?.items.find((template) => template.isDefault)?.id ?? "";
  const create = useSend<object, { id: string }>("POST", `${base}/leases`, {
    done: t.leaseCreated,
    onSuccess: ({ id }) => navigate(`/manage/${propertyId}/leases/${id}`, { replace: true }),
  });
  const edit = (key: number, patch: Partial<Person>) => setPeople((all) => all.map((p) => (p.key === key ? { ...p, ...patch } : p)));
  const badDates = Boolean(endDate) && endDate < startDate;

  const submit = () =>
    create.mutate({
      unitId: unit.id,
      startDate,
      endDate: endDate || undefined,
      rent: Number(rent),
      depositAmount: Number(deposit || 0),
      ...(templateId ? { agreement: { templateId, values: {} } } : {}),
      // As on the web: the tenants are the lease's people, and those with a phone number are invited to it.
      members: people.map((p) => ({ name: p.name.trim(), yearOfBirth: Number(p.yearOfBirth), phoneNumber: p.phone.trim() || undefined })),
    });

  return (
    <>
      <Section title={t.term}>
        <div className="card card-body form">
          <Field label={t.startDate}>
            <DateInput value={startDate} onChange={setStartDate} />
          </Field>
          <Field label={t.endDate} hint={t.openEndedHint}>
            <DateInput value={endDate} onChange={setEndDate} />
          </Field>
          {badDates ? <span className="error">{t.badDates}</span> : null}
          <Field label={`${t.rent} ${t.perMonth}`} hint={rent ? formatMoney(Number(rent)) : undefined}>
            <NumberInput value={rent} onChange={(value) => setRent(value.slice(0, 14))} />
          </Field>
          <Field label={t.deposit} hint={deposit ? formatMoney(Number(deposit)) : undefined}>
            <NumberInput value={deposit} onChange={(value) => setDeposit(value.slice(0, 14))} />
          </Field>
          {templates.data?.items.length ? (
            <Field label={t.agreement}>
              <Chips value={templateId} options={{ "": t.none, ...Object.fromEntries(templates.data.items.map((x) => [x.id, x.name])) }} onChange={setPicked} />
            </Field>
          ) : null}
        </div>
      </Section>

      <Section title={t.tenants}>
        {people.map((p, index) => (
          <div key={p.key} className="card card-body form">
            <div className="row-between">
              <b>
                {t.tenant} {index + 1}
              </b>
              {people.length > 1 ? (
                <Button size="small" variant="tertiary" onClick={() => setPeople((all) => all.filter((x) => x.key !== p.key))}>
                  {t.clear}
                </Button>
              ) : null}
            </div>
            <Input label={t.fullName} value={p.name} maxLength={100} onChange={(event) => edit(p.key, { name: event.target.value })} />
            <Field label={t.yearOfBirth}>
              <NumberInput value={p.yearOfBirth} onChange={(value) => edit(p.key, { yearOfBirth: value.slice(0, 4) })} />
            </Field>
            <Input label={t.phoneOptional} type="text" inputMode="tel" value={p.phone} maxLength={20} onChange={(event) => edit(p.key, { phone: event.target.value })} />
          </div>
        ))}
        <div className="actions">
          <Button size="small" variant="secondary" disabled={people.length >= 10} onClick={() => setPeople((all) => [...all, person(all[all.length - 1].key + 1)])}>
            {t.addTenant}
          </Button>
        </div>
        <p className="muted">{t.inviteHint}</p>
      </Section>

      <div className="bar">
        <Button fullWidth loading={create.isPending} disabled={!startDate || !rent || badDates || !people.every(complete)} onClick={submit}>
          {t.createLease}
        </Button>
      </div>
    </>
  );
}

/** An empty unit: its meters (for the move-in reading) and, for managers, the lease setup. */
export default function NewLeasePage() {
  const { propertyId = "", unitId } = useParams();
  const { canManage, canField } = useRole(propertyId);
  const property = useGet<ManagedProperty>(`/api/admin/properties/${propertyId}`);
  const unit = property.data?.units.find((x) => x.id === unitId);
  return (
    <Page className="page-bg with-bar">
      <Header title={unit ? `${canManage ? t.leaseSetup : t.units} · ${unit.name}` : t.leaseSetup} />
      <Query query={property}>
        {() =>
          unit ? (
            <>
              <UnitMeters propertyId={propertyId} unitId={unit.id} canRead={canField} />
              {canManage ? <LeaseForm propertyId={propertyId} unit={unit} /> : null}
            </>
          ) : null
        }
      </Query>
    </Page>
  );
}
