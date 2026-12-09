import { useInfiniteQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { Paginated } from "@/lib/types";

/** A paginated list that grows with "show more". `path` may already carry a query string. */
export function usePages<T>(path: string) {
  const query = useInfiniteQuery({
    queryKey: [path, "pages"],
    queryFn: ({ pageParam }) => api<Paginated<T>>(`${path}${path.includes("?") ? "&" : "?"}page=${pageParam}&pageSize=20`),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page * last.pageSize < last.total ? last.page + 1 : undefined),
  });
  return { ...query, items: query.data?.pages.flatMap((page) => page.items) };
}
