import { lazy, Suspense, useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Page } from "zmp-ui";
import { t } from "@/lib/i18n";
import type { Point } from "@/lib/position";
import type { PublicPropertyCard } from "@/lib/types";
import { isRadius, NearFilter, type Radius } from "@/components/near-filter";
import { PagedList } from "@/components/paged-list";
import { PropertyCard } from "@/components/property-card";
import { Chips, Ico, Loading, Section } from "@/components/ui";

// The map library is large; load it only once someone opens the map.
const PropertyMap = lazy(() => import("@/components/property-map"));

type Category = "all" | keyof typeof t.categories;

export default function SearchPage() {
  const navigate = useNavigate();
  // The filters live in the URL, so they are still there after coming back from a property.
  const [params, setParams] = useSearchParams();
  const q = params.get("q") ?? "";
  const category = (params.get("category") ?? "all") as Category;
  const view = params.get("view") === "map" ? "map" : "list";
  const [text, setText] = useState(q);
  const lat = params.get("lat");
  const lng = params.get("lng");
  const near: Point | null = lat && lng ? { lat: Number(lat), lng: Number(lng) } : null;
  const radiusParam = params.get("radius");
  const radius: Radius = isRadius(radiusParam) ? radiusParam : "10";

  /** An empty value removes the filter. */
  const setFilters = (values: Record<string, string>) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        for (const [key, value] of Object.entries(values)) {
          if (value) next.set(key, value);
          else next.delete(key);
        }
        return next;
      },
      { replace: true },
    );

  // Search once the person pauses typing.
  useEffect(() => {
    if (text.trim() === q) return;
    const timer = setTimeout(() => setFilters({ q: text.trim() }), 400);
    return () => clearTimeout(timer);
  });

  const query = new URLSearchParams();
  if (q) query.set("q", q);
  if (category !== "all") query.set("category", category);
  if (near) {
    query.set("lat", String(near.lat));
    query.set("lng", String(near.lng));
    query.set("radiusKm", radius);
  }
  const suffix = query.toString();
  const path = `/api/public/properties${suffix ? `?${suffix}` : ""}`;
  const empty = near ? t.noNearby : t.noResults;
  const open = (id: string) => navigate(`/search/${id}`);

  return (
    <Page className="page-bg search-page">
      {/* Our own title row, not ZaUI's Header, so the list/map switch can sit in it. */}
      <header className="title-row">
        <h1>{t.search}</h1>
        {/* Names the view it switches to. */}
        <button type="button" className="view-toggle" onClick={() => setFilters({ view: view === "map" ? "" : "map" })}>
          <Ico name={view === "map" ? "zi-list-1" : "zi-location"} size={16} />
          {t.views[view === "map" ? "list" : "map"]}
        </button>
      </header>
      <Section>
        <div className="form">
          <input className="input" type="search" value={text} maxLength={100} placeholder={t.searchHint} onChange={(event) => setText(event.target.value)} />
          <NearFilter
            near={near}
            radius={radius}
            onNear={(point) => setFilters({ lat: point ? String(point.lat) : "", lng: point ? String(point.lng) : "" })}
            onRadius={(value) => setFilters({ radius: value })}
          >
            <Chips<Category>
              value={category}
              options={{ all: t.allCategories, ...t.categories }}
              onChange={(value) => setFilters({ category: value === "all" ? "" : value })}
            />
          </NearFilter>
        </div>
      </Section>
      {/* Fills the rest of the screen; the results scroll or pan inside it. */}
      <div className="display">
        {view === "map" ? (
          <Suspense fallback={<Loading />}>
            <PropertyMap path={path} near={near} empty={empty} onOpen={open} />
          </Suspense>
        ) : (
          <div className="display-scroll">
            <PagedList<PublicPropertyCard> path={path} empty={empty}>
              {(property) => <PropertyCard key={property.id} property={property} onClick={() => open(property.id)} />}
            </PagedList>
          </div>
        )}
      </div>
    </Page>
  );
}
