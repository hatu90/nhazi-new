"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { HStack, VStack } from "@astryxdesign/core/Stack";
import { Text } from "@astryxdesign/core/Text";
import { api } from "@/client/lib/api";
import type { ICoordinates, IPlaceSearchResponse } from "@/client/lib/types";
import { LocationMap } from "./location-map";

/** ~1 m precision is plenty and keeps stored values short. */
const round5 = (n: number) => Math.round(n * 1e5) / 1e5;

/**
 * The property's map pin. Changing the address (`query`) moves it there; clicking or dragging fine-tunes it.
 * The address the form opened with is not looked up again, so opening the editor never overrides a saved pin.
 */
export function LocationPin({ value, onChange, query }: { value: ICoordinates | null; onChange: (value: ICoordinates | null) => void; query: string }) {
  const t = useTranslations("Property");
  const [problem, setProblem] = useState<string | null>(null);
  const lookedUp = useRef(query);
  const set = (at: ICoordinates) => {
    setProblem(null);
    onChange({ lat: round5(at.lat), lng: round5(at.lng) });
  };
  const setRef = useRef(set);
  useEffect(() => {
    setRef.current = set;
  });
  const notFound = t("addressNotFound");

  useEffect(() => {
    if (!query || query === lookedUp.current) return;
    let stale = false;
    // Wait for typing to settle: the geocoder is meant for light use.
    const timer = setTimeout(() => {
      api<IPlaceSearchResponse>(`/api/public/places?q=${encodeURIComponent(query.slice(0, 200))}`)
        .then(({ items }) => {
          if (stale) return;
          lookedUp.current = query;
          if (items[0]) setRef.current(items[0]);
          else setProblem(notFound);
        })
        .catch(() => !stale && setProblem(notFound));
    }, 800);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [query, notFound]);

  const useMine = () => {
    if (!("geolocation" in navigator)) return setProblem(t("noGeolocation"));
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => set({ lat: coords.latitude, lng: coords.longitude }),
      () => setProblem(t("noGeolocation")),
      { timeout: 10_000 },
    );
  };

  return (
    <VStack gap={2}>
      <Text weight="semibold">{t("mapPin")}</Text>
      <LocationMap label={t("mapPin")} value={value} onChange={set} />
      <HStack gap={2} wrap="wrap">
        <Button label={t("useMyLocation")} variant="secondary" onClick={useMine} />
        {value ? <Button label={t("removePin")} variant="ghost" onClick={() => onChange(null)} /> : null}
      </HStack>
      <Text size="sm" color="secondary">
        {problem ?? (value ? `${value.lat.toFixed(5)}, ${value.lng.toFixed(5)}` : t("pinHelp"))}
      </Text>
    </VStack>
  );
}
