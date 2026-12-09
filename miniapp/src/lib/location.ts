import { useQuery } from "@tanstack/react-query";

/** Province / ward lists come from the public provinces API, as on the web; the property stores a snapshot. */
const BASE = "https://provinces.open-api.vn/api/v2";

export type Province = { code: number; name: string; codename: string };
export type Ward = Province & { provinceCode: number };

async function get<T>(path: string): Promise<T> {
  const response = await fetch(`${BASE}${path}`);
  if (!response.ok) throw new Error("Could not load the address list.");
  return (await response.json()) as T;
}

export const useProvinces = () =>
  useQuery({
    queryKey: ["location", "provinces"],
    staleTime: Infinity,
    queryFn: async (): Promise<Province[]> => (await get<Province[]>("/p/")).map(({ code, name, codename }) => ({ code, name, codename })),
  });

export const useWards = (provinceCode: number | undefined) =>
  useQuery({
    queryKey: ["location", "wards", provinceCode],
    enabled: provinceCode !== undefined,
    staleTime: Infinity,
    queryFn: async (): Promise<Ward[]> => {
      const { wards } = await get<{ wards: (Province & { province_code: number })[] }>(`/p/${provinceCode}?depth=2`);
      return wards.map((w) => ({ code: w.code, name: w.name, codename: w.codename, provinceCode: w.province_code }));
    },
  });
