import { useState } from "react";
import { useParams } from "react-router-dom";
import { Button, Header, Input, List, Page } from "zmp-ui";
import { addDays, formatDate, formatMoney, todayIso } from "@/lib/format";
import { useRole, useSend } from "@/lib/hooks";
import { t } from "@/lib/i18n";
import type { PriceTier, Service, UsageBase } from "@/lib/types";
import { PagedList } from "@/components/paged-list";
import { Chips, DateInput, Field, FormSheet, Ico, NumberInput, wrapped } from "@/components/ui";

/** Only these are priced by quantity, so only these can have tiers; the rest are one flat price. */
const tiered = (base: UsageBase) => base === "meter" || base === "member";

/** A tier as typed. The last one has no upper limit. */
type Draft = { upTo: string; rate: string };

const toDrafts = (tiers: PriceTier[]): Draft[] => tiers.map((tier) => ({ upTo: tier.upTo === null ? "" : String(tier.upTo), rate: String(tier.rate) }));
const toTiers = (drafts: Draft[]): PriceTier[] => drafts.map((d, i) => ({ upTo: i === drafts.length - 1 ? null : Number(d.upTo), rate: Number(d.rate) }));
const valid = (drafts: Draft[]) =>
  drafts.every((d, i) => d.rate !== "" && (i === drafts.length - 1 || Number(d.upTo) > Number(drafts[i - 1]?.upTo ?? 0)));

const priceText = (tiers: PriceTier[], unit: string | null) => {
  const per = unit ? `/${unit}` : "";
  const first = `${formatMoney(tiers[0].rate)}${per}`;
  return tiers.length > 1 ? `${t.from} ${first}` : first;
};

function TierFields({ drafts, onChange, canTier }: { drafts: Draft[]; onChange: (drafts: Draft[]) => void; canTier: boolean }) {
  const edit = (index: number, patch: Partial<Draft>) => onChange(drafts.map((d, i) => (i === index ? { ...d, ...patch } : d)));
  return (
    <>
      {drafts.map((draft, index) => (
        <div key={index} className="fields" data-removable={drafts.length > 1 && index === drafts.length - 2}>
          {index < drafts.length - 1 ? (
            <Field label={t.tierUpTo}>
              <NumberInput value={draft.upTo} onChange={(upTo) => edit(index, { upTo: upTo.slice(0, 9) })} />
            </Field>
          ) : null}
          <Field label={drafts.length > 1 && index === drafts.length - 1 ? t.tierAbove : t.price} hint={draft.rate ? formatMoney(Number(draft.rate)) : undefined}>
            <NumberInput value={draft.rate} onChange={(rate) => edit(index, { rate: rate.slice(0, 14) })} />
          </Field>
          {drafts.length > 1 && index === drafts.length - 2 ? (
            <button type="button" className="tier-remove" aria-label={t.removeTier} onClick={() => onChange(drafts.filter((_, i) => i !== index))}>
              <Ico name="zi-close" size={18} />
            </button>
          ) : null}
        </div>
      ))}
      {canTier ? (
        <div className="row">
          <Button size="small" variant="secondary" disabled={drafts.length >= 20} onClick={() => onChange([...drafts, { upTo: "", rate: "" }])}>
            {t.addTier}
          </Button>
        </div>
      ) : null}
    </>
  );
}

function NewServiceSheet({ path, onClose }: { path: string; onClose: () => void }) {
  const [name, setName] = useState("");
  const [usageBase, setUsageBase] = useState<UsageBase>("meter");
  const [unit, setUnit] = useState("");
  const [drafts, setDrafts] = useState<Draft[]>([{ upTo: "", rate: "" }]);
  const save = useSend<object>("POST", path, { done: t.saved, onSuccess: onClose });
  return (
    <FormSheet title={t.addService} onClose={onClose}>
      <Input label={t.serviceName} value={name} maxLength={100} onChange={(event) => setName(event.target.value)} />
      <Field label={t.chargedBy}>
        <Chips<UsageBase>
          value={usageBase}
          options={t.usageBases}
          onChange={(base) => {
            setUsageBase(base);
            if (!tiered(base)) setDrafts((all) => [all[all.length - 1]]);
          }}
        />
      </Field>
      <Input label={t.unitOfMeasure} placeholder="kWh, m³…" value={unit} maxLength={30} onChange={(event) => setUnit(event.target.value)} />
      <TierFields drafts={drafts} onChange={setDrafts} canTier={tiered(usageBase)} />
      <Button
        fullWidth
        loading={save.isPending}
        disabled={!name.trim() || !valid(drafts)}
        onClick={() => save.mutate({ name: name.trim(), usageBase, unitOfMeasure: unit.trim() || undefined, prices: [{ effectiveDate: todayIso(), tiers: toTiers(drafts) }] })}
      >
        {t.save}
      </Button>
    </FormSheet>
  );
}

/** A price change is a new version from a date after every earlier one; past invoices keep theirs. */
function PriceSheet({ path, service, onClose }: { path: string; service: Service; onClose: () => void }) {
  const latest = service.prices[service.prices.length - 1];
  const earliest = addDays(latest.effectiveDate, 1);
  const [effectiveDate, setEffectiveDate] = useState(earliest > todayIso() ? earliest : todayIso());
  const [drafts, setDrafts] = useState(() => toDrafts(latest.tiers));
  const save = useSend<object>("POST", `${path}/${service.id}/prices`, { done: t.saved, onSuccess: onClose });
  return (
    <FormSheet title={`${t.newPrice} · ${service.name}`} onClose={onClose}>
      <span className="muted">
        {t.currentPrice}: {priceText(latest.tiers, service.unitOfMeasure)} ({formatDate(latest.effectiveDate)})
      </span>
      <Field label={t.effectiveFrom}>
        <DateInput value={effectiveDate} onChange={setEffectiveDate} />
      </Field>
      <TierFields drafts={drafts} onChange={setDrafts} canTier={tiered(service.usageBase)} />
      <Button
        fullWidth
        loading={save.isPending}
        disabled={effectiveDate < earliest || !valid(drafts)}
        onClick={() => save.mutate({ effectiveDate, tiers: toTiers(drafts) })}
      >
        {t.save}
      </Button>
    </FormSheet>
  );
}

export default function ServicesPage() {
  const { propertyId = "" } = useParams();
  const { canManage } = useRole(propertyId);
  const path = `/api/admin/properties/${propertyId}/services`;
  const [adding, setAdding] = useState(false);
  const [pricing, setPricing] = useState<Service | null>(null);
  return (
    <Page className="page-bg with-bar">
      <Header title={t.services} />
      <PagedList<Service> path={path} empty={t.noServices} groups={{ of: (service) => `${t.chargedBy}: ${t.usageBases[service.usageBase]}` }}>
        {(service) => (
          <List.Item
            key={service.id}
            title={wrapped(service.name)}
            subTitle={`${t.effectiveFrom} ${formatDate(service.prices[service.prices.length - 1].effectiveDate)}`}
            suffix={
              <span className="row">
                <b>{priceText(service.prices[service.prices.length - 1].tiers, service.unitOfMeasure)}</b>
                {canManage ? <Ico name="zi-chevron-right" /> : null}
              </span>
            }
            onClick={canManage ? () => setPricing(service) : undefined}
          />
        )}
      </PagedList>
      {canManage ? (
        <div className="bar">
          <Button fullWidth onClick={() => setAdding(true)}>
            {t.addService}
          </Button>
        </div>
      ) : null}
      {adding ? <NewServiceSheet path={path} onClose={() => setAdding(false)} /> : null}
      {pricing ? <PriceSheet path={path} service={pricing} onClose={() => setPricing(null)} /> : null}
    </Page>
  );
}
