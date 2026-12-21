import { lazy, Suspense, useState } from "react";
import { Button, Input, Select, Switch } from "zmp-ui";
import { formatMoney } from "@/lib/format";
import { t } from "@/lib/i18n";
import { useProvinces, useWards, type Province, type Ward } from "@/lib/location";
import type { Point } from "@/lib/position";
import type { ManagedProperty, PropertyCategory } from "@/lib/types";
import { NearbyPlaces, type Place } from "@/components/nearby-places";
import { Chips, Field, Loading, NumberInput, Section } from "@/components/ui";

// MapLibre is large; load it only where a map is shown.
const PinPicker = lazy(() => import("@/components/pin-picker"));

/** The saved entry stands in for the fetched one, so it shows before the list loads and survives leaving the list. */
const withSaved = <T extends Province>(list: T[] = [], saved: T | undefined) => {
  if (!saved) return list;
  return list.some((x) => x.code === saved.code) ? list.map((x) => (x.code === saved.code ? saved : x)) : [saved, ...list];
};

/** State of the property form, shared by adding and editing. Photos are handled elsewhere. */
export function usePropertyFields(initial?: ManagedProperty) {
  const [name, setName] = useState(initial?.name ?? "");
  const [category, setCategory] = useState<PropertyCategory>(initial?.category ?? "apartment");
  const [street, setStreet] = useState(initial?.street ?? "");
  const [provinceCode, setProvinceCode] = useState(initial?.province.code);
  const [wardCode, setWardCode] = useState(initial?.ward.code);
  const [pin, setPin] = useState<Point | null>(
    initial && initial.latitude !== null && initial.longitude !== null ? { lat: initial.latitude, lng: initial.longitude } : null,
  );
  const [rentFrom, setRentFrom] = useState(initial?.rentPriceFrom?.toString() ?? "");
  const [rentTo, setRentTo] = useState(initial?.rentPriceTo?.toString() ?? "");
  const [negotiable, setNegotiable] = useState(initial?.rentNegotiable ?? false);
  const [rules, setRules] = useState(initial?.rules.join("\n") ?? "");
  const [places, setPlaces] = useState<Place[]>(
    () => initial?.referenceAddresses.map((r) => ({ id: r.id, name: r.name, distance: r.distance?.toString() ?? "" })) ?? [],
  );
  const provinces = useProvinces();
  const wards = useWards(provinceCode);
  const provinceList: Province[] = withSaved(provinces.data, initial?.province);
  const wardList: Ward[] = withSaved(wards.data, initial && initial.province.code === provinceCode ? initial.ward : undefined);
  const province = provinceList.find((p) => p.code === provinceCode);
  const ward = wardList.find((w) => w.code === wardCode);
  const badRange = Boolean(rentFrom && rentTo) && Number(rentFrom) > Number(rentTo);

  return {
    valid: Boolean(name.trim() && street.trim() && province && ward) && !badRange,
    /** What is sent to the server. An empty price is null, which clears it. */
    values: {
      name: name.trim(),
      category,
      street: street.trim(),
      province,
      ward,
      coordinates: pin,
      rentPriceFrom: rentFrom ? Number(rentFrom) : null,
      rentPriceTo: rentTo ? Number(rentTo) : null,
      rentNegotiable: negotiable,
      // The whole set: an existing place goes by id, a new one by name.
      referenceAddresses: places.map((p) => ({ ...(p.id ? { id: p.id } : { name: p.name }), distance: p.distance ? Number(p.distance) : null })),
      rules: rules.split("\n").map((rule) => rule.trim().slice(0, 500)).filter(Boolean).slice(0, 100),
    },
    form: { name, setName, category, setCategory, street, setStreet, provinceCode, setProvinceCode, wardCode, setWardCode, pin, setPin, rentFrom, setRentFrom, rentTo, setRentTo, negotiable, setNegotiable, places, setPlaces, rules, setRules, provinces, wards, provinceList, wardList, province, ward, badRange },
  };
}

type Props = { fields: ReturnType<typeof usePropertyFields> };

/** Name, category, address, nearby places and rent. */
export function PropertyFields({ fields }: Props) {
  const { name, setName, category, setCategory, street, setStreet, provinceCode, setProvinceCode, wardCode, setWardCode, pin, setPin, rentFrom, setRentFrom, rentTo, setRentTo, negotiable, setNegotiable, places, setPlaces, provinces, wards, provinceList, wardList, province, ward, badRange } = fields.form;
  return (
    <>
      <Section>
        <div className="card card-body form">
          <Input label={t.propertyName} value={name} maxLength={200} onChange={(event) => setName(event.target.value)} />
          <Field label={t.category}>
            <Chips<PropertyCategory> value={category} options={t.categories} onChange={setCategory} />
          </Field>
        </div>
      </Section>

      <Section title={t.address}>
        <div className="card card-body form">
          <Input label={t.street} value={street} maxLength={300} onChange={(event) => setStreet(event.target.value)} />
          {provinces.error ?? wards.error ? (
            <div className="row-between">
              <span className="error">{t.loadFailed}</span>
              <Button size="small" variant="secondary" onClick={() => void (provinces.error ? provinces : wards).refetch()}>
                {t.retry}
              </Button>
            </div>
          ) : null}
          <Select
            label={t.province}
            value={provinceCode}
            placeholder={provinces.isLoading ? "…" : t.province}
            closeOnSelect
            onChange={(value) => {
              setProvinceCode(Number(value));
              setWardCode(undefined);
            }}
          >
            {provinceList.map((p) => (
              <Select.Option key={p.code} value={p.code} title={p.name} />
            ))}
          </Select>
          <Select
            // Remounted per province, so the previous one's ward does not stay on show.
            key={provinceCode}
            label={t.ward}
            value={wardCode}
            placeholder={wards.isLoading ? "…" : t.ward}
            disabled={provinceCode === undefined}
            closeOnSelect
            onChange={(value) => setWardCode(Number(value))}
          >
            {wardList.map((w) => (
              <Select.Option key={w.code} value={w.code} title={w.name} />
            ))}
          </Select>
          <Suspense fallback={<Loading />}>
            <PinPicker value={pin} onChange={setPin} address={street.trim() && ward && province ? `${street.trim()}, ${ward.name}, ${province.name}` : ""} />
          </Suspense>
        </div>
      </Section>

      <Section title={t.nearbyPlaces}>
        <NearbyPlaces value={places} onChange={setPlaces} />
      </Section>

      <Section title={t.rent}>
        <div className="card card-body form">
          <Field label={t.rentFrom} hint={rentFrom ? formatMoney(Number(rentFrom)) : undefined}>
            <NumberInput value={rentFrom} onChange={(value) => setRentFrom(value.slice(0, 14))} />
          </Field>
          <Field label={t.rentTo} hint={rentTo ? formatMoney(Number(rentTo)) : undefined}>
            <NumberInput value={rentTo} onChange={(value) => setRentTo(value.slice(0, 14))} />
          </Field>
          {badRange ? <span className="error">{t.badRentRange}</span> : null}
          <div className="row-between">
            <span>{t.negotiable}</span>
            <Switch checked={negotiable} onChange={(event) => setNegotiable(event.target.checked)} />
          </div>
        </div>
      </Section>
    </>
  );
}

export function RulesField({ fields }: Props) {
  const { rules, setRules } = fields.form;
  return (
    <Section title={t.houseRules}>
      <div className="card card-body">
        <Input.TextArea label={t.rulesHint} value={rules} onChange={(event) => setRules(event.target.value)} />
      </div>
    </Section>
  );
}
