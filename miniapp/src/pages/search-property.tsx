import { useState } from "react";
import { useParams } from "react-router-dom";
import { Button, Header, ImageViewer, Input, Page } from "zmp-ui";
import { useAuth } from "@/lib/auth";
import { formatMoney, rentRange } from "@/lib/format";
import { useGet, useSend } from "@/lib/hooks";
import { t } from "@/lib/i18n";
import type { PublicPropertyDetail } from "@/lib/types";
import { Badge, Chips, Empty, Facts, Field, FormSheet, Query, Row, Section } from "@/components/ui";

type Unit = PublicPropertyDetail["units"][number];
type Service = PublicPropertyDetail["services"][number];

const servicePrice = (service: Service) => {
  const [first, ...rest] = service.tiers;
  if (!first) return "—";
  const per = service.unitOfMeasure ? `/${service.unitOfMeasure}` : service.usageBase === "member" ? t.perPerson : service.usageBase === "lease" ? t.perMonth : "";
  const price = `${formatMoney(first.rate)}${per}`;
  return rest.length ? `${t.from} ${price}` : price;
};

const unitFacts = (unit: Unit) =>
  [
    `${t.floor} ${unit.floor}`,
    `${unit.area} m²`,
    unit.bedrooms === null ? null : `${t.bedrooms}: ${unit.bedrooms}`,
    unit.bathrooms === null ? null : `${t.bathrooms}: ${unit.bathrooms}`,
  ]
    .filter(Boolean)
    .join(" · ");

function EnquirySheet({ propertyId, units, onClose }: { propertyId: string; units: Unit[]; onClose: () => void }) {
  const [message, setMessage] = useState("");
  const [unitId, setUnitId] = useState("");
  const send = useSend<{ message: string; unitId?: string }>("POST", `/api/public/properties/${propertyId}/enquiries`, {
    done: t.enquirySent,
    onSuccess: onClose,
  });
  return (
    <FormSheet title={t.sendEnquiry} onClose={onClose}>
      {units.length ? (
        <Field label={t.unitOptional}>
          <Chips value={unitId} options={Object.fromEntries([["", t.anyUnit], ...units.map((unit) => [unit.id, unit.name])])} onChange={setUnitId} />
        </Field>
      ) : null}
      <Input.TextArea label={t.message} value={message} maxLength={2000} onChange={(event) => setMessage(event.target.value)} />
      <Button fullWidth loading={send.isPending} disabled={!message.trim()} onClick={() => send.mutate({ message: message.trim(), unitId: unitId || undefined })}>
        {t.send}
      </Button>
    </FormSheet>
  );
}

function Detail({ property }: { property: PublicPropertyDetail }) {
  const { signedIn, signIn, busy, error } = useAuth();
  const [enquiring, setEnquiring] = useState(false);
  const [viewing, setViewing] = useState<number | null>(null);
  const empty = new Set(property.emptyUnitIds);
  const available = property.units.filter((unit) => empty.has(unit.id));
  return (
    <>
      {property.imageUrls.length ? (
        <div className="gallery">
          {property.imageUrls.map((url, i) => (
            <button key={url} type="button" aria-label={`${t.photo} ${i + 1}`} onClick={() => setViewing(i)}>
              <img src={url} alt="" loading="lazy" />
            </button>
          ))}
        </div>
      ) : null}
      {/* Stays mounted: ZaUI unlocks the page's scrolling only when `visible` turns false. */}
      <ImageViewer
        images={property.imageUrls.map((src) => ({ src, alt: property.name }))}
        activeIndex={viewing ?? 0}
        visible={viewing !== null}
        onClose={() => setViewing(null)}
      />
      <Section title={property.name}>
        <div className="wrap">
          <Badge tone="info">{t.categories[property.category]}</Badge>
          {property.verificationStatus !== "none" ? (
            <Badge tone={property.verificationStatus === "verified" ? "success" : "info"}>{t.verification[property.verificationStatus]}</Badge>
          ) : null}
        </div>
        <p className="sub">
          {property.street}, {property.ward.name}, {property.province.name}
        </p>
        <Facts
          rows={[
            [t.rent, rentRange(property.rentPriceFrom, property.rentPriceTo, property.rentNegotiable, t.negotiable)],
            ...property.referenceAddresses.map((r): [string, string] => [`${t.near} ${r.name}`, r.distance === null ? "" : `${r.distance} m`]),
          ]}
        />
      </Section>
      <Section title={t.availableUnits}>
        {available.length ? (
          available.map((unit) => (
            <Row
              key={unit.id}
              title={unit.name}
              detail={unitFacts(unit)}
              trailing={<b>{rentRange(unit.rentPrice, null, unit.rentNegotiable, t.negotiable)}</b>}
            />
          ))
        ) : (
          <Empty icon="zi-home" text={t.noAvailable} />
        )}
      </Section>
      {property.services.length ? (
        <Section title={t.services}>
          {property.services.map((service) => (
            <Row key={service.name} title={service.name} detail={service.description} trailing={<span>{servicePrice(service)}</span>} />
          ))}
        </Section>
      ) : null}
      {property.rules.length ? (
        <Section title={t.houseRules}>
          <ul className="card card-body bullets">
            {property.rules.map((rule, index) => (
              <li key={index}>{rule}</li>
            ))}
          </ul>
        </Section>
      ) : null}
      {property.inventoryItems.length ? (
        <Section title={t.providedItems}>
          <div className="wrap">
            {property.inventoryItems.map((item) => (
              <Badge key={item}>{item}</Badge>
            ))}
          </div>
        </Section>
      ) : null}
      <div className="bar">
        {!signedIn && error ? <p className="error">{error}</p> : null}
        <Button fullWidth loading={busy} onClick={() => (signedIn ? setEnquiring(true) : void signIn())}>
          {signedIn ? t.sendEnquiry : t.signInToEnquire}
        </Button>
      </div>
      {enquiring ? <EnquirySheet propertyId={property.id} units={available} onClose={() => setEnquiring(false)} /> : null}
    </>
  );
}

export default function SearchPropertyPage() {
  const { propertyId } = useParams();
  const query = useGet<PublicPropertyDetail>(`/api/public/properties/${propertyId}`);
  return (
    <Page className="page-bg with-bar">
      <Header title={t.property} />
      <Query query={query}>{(property) => <Detail property={property} />}</Query>
    </Page>
  );
}
