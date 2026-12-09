import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Button, Header, Input, Page, Switch } from "zmp-ui";
import { formatMoney } from "@/lib/format";
import { useGet, useSend } from "@/lib/hooks";
import { t } from "@/lib/i18n";
import type { ManagedProperty } from "@/lib/types";
import { Chips, Field, NumberInput, Section } from "@/components/ui";

/** The most one bulk request takes. */
const BULK_MAX = 200;

type Mode = "one" | "many";

/** Rooms named by floor: floor 1 gives 101, 102…; floor 12 gives 1201… */
function generate(prefix: string, fromFloor: number, toFloor: number, perFloor: number) {
  const units: { name: string; floor: number }[] = [];
  for (let floor = fromFloor; floor <= toFloor && units.length <= BULK_MAX; floor++) {
    for (let n = 1; n <= perFloor && units.length <= BULK_MAX; n++) {
      units.push({ name: `${prefix}${floor}${String(n).padStart(2, "0")}`, floor });
    }
  }
  return units;
}

export default function NewUnitsPage() {
  const { propertyId = "" } = useParams();
  const navigate = useNavigate();
  const base = `/api/admin/properties/${propertyId}`;
  const property = useGet<ManagedProperty>(base);
  const [mode, setMode] = useState<Mode>("one");

  const [name, setName] = useState("");
  const [floor, setFloor] = useState("1");

  const [prefix, setPrefix] = useState("P");
  const [fromFloor, setFromFloor] = useState("1");
  const [toFloor, setToFloor] = useState("1");
  const [perFloor, setPerFloor] = useState("4");
  const [skipped, setSkipped] = useState<string[]>([]);

  // What every new unit shares.
  const [area, setArea] = useState("");
  const [rent, setRent] = useState("");
  const [negotiable, setNegotiable] = useState(false);
  const [bedrooms, setBedrooms] = useState("");
  const [bathrooms, setBathrooms] = useState("");

  const taken = new Set(property.data?.units.map((unit) => unit.name.trim().toLowerCase()));
  const exists = (unitName: string) => taken.has(unitName.trim().toLowerCase());
  const generated = generate(prefix.trim(), Number(fromFloor), fromFloor && toFloor ? Number(toFloor) : -1, Number(perFloor));
  const chosen = generated.filter((unit) => !skipped.includes(unit.name) && !exists(unit.name));
  const tooMany = generated.length > BULK_MAX;

  const done = { done: t.unitsAdded, onSuccess: () => navigate(-1) };
  const createOne = useSend<object>("POST", `${base}/units`, done);
  const createMany = useSend<object>("POST", `${base}/units/bulk`, done);

  const shared = {
    area: Number(area),
    rentPrice: rent ? Number(rent) : undefined,
    rentNegotiable: negotiable,
    bedrooms: bedrooms ? Number(bedrooms) : undefined,
    bathrooms: bathrooms ? Number(bathrooms) : undefined,
  };
  const submit = () =>
    mode === "one"
      ? createOne.mutate({ name: name.trim(), floor: Number(floor), ...shared })
      : createMany.mutate({ items: chosen.map((unit) => ({ ...unit, ...shared })) });
  const ready = Number(area) > 0 && (mode === "one" ? Boolean(name.trim() && floor) && !exists(name) : chosen.length > 0 && !tooMany);

  return (
    <Page className="page-bg with-bar">
      <Header title={t.addUnits} />
      <Section>
        <Chips<Mode> value={mode} options={t.unitModes} onChange={setMode} />
      </Section>

      {mode === "one" ? (
        <Section>
          <div className="card card-body form">
            <Input label={t.unitName} value={name} maxLength={100} onChange={(event) => setName(event.target.value)} />
            {name && exists(name) ? <span className="error">{t.unitExists}</span> : null}
            <Field label={t.floor}>
              <NumberInput value={floor} onChange={(value) => setFloor(value.slice(0, 2))} />
            </Field>
          </div>
        </Section>
      ) : (
        <Section>
          <div className="card card-body form">
            <div className="fields">
              <Field label={t.fromFloor}>
                <NumberInput value={fromFloor} onChange={(value) => setFromFloor(value.slice(0, 2))} />
              </Field>
              <Field label={t.toFloor}>
                <NumberInput value={toFloor} onChange={(value) => setToFloor(value.slice(0, 2))} />
              </Field>
              <Field label={t.perFloor}>
                <NumberInput value={perFloor} onChange={(value) => setPerFloor(value.slice(0, 2))} />
              </Field>
              <Field label={t.namePrefix}>
                <input className="input" value={prefix} maxLength={20} onChange={(event) => setPrefix(event.target.value)} />
              </Field>
            </div>
          </div>
        </Section>
      )}

      <Section title={mode === "many" ? t.sharedByAll : undefined}>
        <div className="card card-body form">
          <div className="fields">
            <Field label={`${t.area} (m²)`}>
              <NumberInput decimal value={area} onChange={setArea} />
            </Field>
            <Field label={t.rent} hint={rent ? formatMoney(Number(rent)) : undefined}>
              <NumberInput value={rent} onChange={(value) => setRent(value.slice(0, 14))} />
            </Field>
            <Field label={t.bedrooms}>
              <NumberInput value={bedrooms} onChange={(value) => setBedrooms(String(Math.min(50, Number(value)) || value.slice(0, 1)))} />
            </Field>
            <Field label={t.bathrooms}>
              <NumberInput value={bathrooms} onChange={(value) => setBathrooms(String(Math.min(50, Number(value)) || value.slice(0, 1)))} />
            </Field>
          </div>
          <div className="row-between">
            <span>{t.negotiable}</span>
            <Switch checked={negotiable} onChange={(event) => setNegotiable(event.target.checked)} />
          </div>
        </div>
      </Section>

      {mode === "many" ? (
        <Section title={`${t.preview} (${tooMany ? `>${BULK_MAX}` : chosen.length})`}>
          {tooMany ? (
            <span className="error">{t.tooManyUnits}</span>
          ) : (
            <div className="card card-body form">
              <div className="wrap">
                {generated.map((unit) => (
                  <button
                    key={unit.name}
                    type="button"
                    className="chip"
                    disabled={exists(unit.name)}
                    data-active={!exists(unit.name) && !skipped.includes(unit.name)}
                    onClick={() => setSkipped((all) => (all.includes(unit.name) ? all.filter((x) => x !== unit.name) : [...all, unit.name]))}
                  >
                    {unit.name}
                  </button>
                ))}
              </div>
              <span className="muted">{t.previewHint}</span>
            </div>
          )}
        </Section>
      ) : null}

      <div className="bar">
        <Button fullWidth loading={createOne.isPending || createMany.isPending} disabled={!ready || !property.data} onClick={submit}>
          {mode === "one" ? t.save : `${t.addUnits} (${tooMany ? 0 : chosen.length})`}
        </Button>
      </div>
    </Page>
  );
}
