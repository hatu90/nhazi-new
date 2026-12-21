import { useEffect, useState } from "react";
import { Button, List } from "zmp-ui";
import { useGet } from "@/lib/hooks";
import { t } from "@/lib/i18n";
import type { Paginated } from "@/lib/types";
import { Field, FormSheet, Ico, NumberInput, Query, wrapped } from "@/components/ui";

/** The server takes at most this many per property. */
const MAX_PLACES = 20;

/** `id` is unset for a place the server is about to create from its name; `distance` is in meters, "" when unknown. */
export type Place = { id?: string; name: string; distance: string };

/** Same rule as the server's slug. Used only to spot a place that is already there. */
const slug = (name: string) => name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

/** Search the places shared by all properties, or add a new one by name. */
function PlaceSheet({ taken, onPick, onClose }: { taken: Set<string>; onPick: (place: Place) => void; onClose: () => void }) {
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  const typed = text.trim();
  useEffect(() => {
    const timer = setTimeout(() => setQuery(typed), 300);
    return () => clearTimeout(timer);
  }, [typed]);
  const found = useGet<Paginated<{ id: string; name: string; slug: string }>>(`/api/public/reference-addresses?pageSize=8${query ? `&q=${encodeURIComponent(query)}` : ""}`);
  const pick = (place: Place) => {
    onPick(place);
    onClose();
  };

  return (
    <FormSheet title={t.addPlace} onClose={onClose}>
      <input className="input" value={text} maxLength={100} placeholder={t.searchPlace} onChange={(event) => setText(event.target.value)} />
      <Query query={found}>
        {({ items }) => {
          const results = items.filter((x) => !taken.has(x.slug));
          const key = slug(typed);
          // Only once the results are for what is typed, or an existing place could be offered as a new one.
          const isNew = query === typed && key !== "" && !taken.has(key) && !items.some((x) => x.slug === key);
          return (
            <List className="group">
              {results.map((x) => (
                <List.Item key={x.id} title={wrapped(x.name)} onClick={() => pick({ id: x.id, name: x.name, distance: "" })} />
              ))}
              {isNew ? <List.Item title={wrapped(`${t.add} “${typed}”`)} prefix={<Ico name="zi-plus-circle" size={22} />} onClick={() => pick({ name: typed, distance: "" })} /> : null}
            </List>
          );
        }}
      </Query>
    </FormSheet>
  );
}

export function NearbyPlaces({ value, onChange }: { value: Place[]; onChange: (value: Place[]) => void }) {
  const [adding, setAdding] = useState(false);
  return (
    <div className="card card-body form">
      {value.map((place) => (
        <div key={place.id ?? place.name}>
          <div className="row-between">
            <span className="grow">{place.name}</span>
            <Button size="small" variant="tertiary" onClick={() => onChange(value.filter((x) => x !== place))}>
              {t.remove}
            </Button>
          </div>
          <Field label={t.distanceMeters}>
            <NumberInput value={place.distance} onChange={(distance) => onChange(value.map((x) => (x === place ? { ...x, distance: distance.slice(0, 6) } : x)))} />
          </Field>
        </div>
      ))}
      {value.length < MAX_PLACES ? (
        <Button variant="secondary" onClick={() => setAdding(true)}>
          {t.addPlace}
        </Button>
      ) : null}
      {adding ? <PlaceSheet taken={new Set(value.map((x) => slug(x.name)))} onPick={(place) => onChange([...value, place])} onClose={() => setAdding(false)} /> : null}
    </div>
  );
}
