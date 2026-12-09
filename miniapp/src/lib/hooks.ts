import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSnackbar } from "zmp-ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { errorText } from "@/lib/i18n";
import type { Me, Paginated, PropertyRole } from "@/lib/types";

/** GET `path`, cached under it. */
export const useGet = <T>(path: string, enabled = true) => useQuery({ queryKey: [path], queryFn: () => api<T>(path), enabled });

/**
 * A write. On success everything on screen is refetched: a payment or a closed period changes several lists at once,
 * and the app is small enough that listing them per action isn't worth getting wrong.
 */
export function useSend<TBody = void, TResult = unknown>(
  method: "POST" | "PATCH" | "DELETE",
  path: string | ((body: TBody) => string),
  { done, onSuccess }: { done?: string; onSuccess?: (result: TResult) => void } = {},
) {
  const queryClient = useQueryClient();
  const { openSnackbar } = useSnackbar();
  return useMutation({
    mutationFn: (body: TBody) => api<TResult>(typeof path === "function" ? path(body) : path, { method, body: method === "DELETE" ? undefined : (body ?? undefined) }),
    onSuccess: (result) => {
      // Not the invoice previews: the period one was computed for may be the one just closed.
      void queryClient.invalidateQueries({ predicate: (query) => !String(query.queryKey[0]).endsWith("/preview") });
      if (done) openSnackbar({ text: done, type: "success" });
      onSuccess?.(result);
    },
    onError: (error) => {
      openSnackbar({ text: errorText(error), type: "error" });
    },
  });
}

export function useMe() {
  const { signedIn } = useAuth();
  return useGet<Me>("/api/me", signedIn);
}

/** Every page of a list, for screens that need the whole of it. */
export const useAll = <T>(path: string) =>
  useQuery({
    queryKey: [path, "all"],
    queryFn: async () => {
      const items: T[] = [];
      for (let page = 1; ; page++) {
        const data = await api<Paginated<T>>(`${path}${path.includes("?") ? "&" : "?"}page=${page}&pageSize=100`);
        items.push(...data.items);
        if (!data.items.length || items.length >= data.total) return items;
      }
    },
  });

export const useUnread = () => useGet<{ unread: number }>("/api/me/notifications/unread-count").data?.unread ?? 0;

/** What the signed-in person may do on a property. The server enforces the same rules. */
export function useRole(propertyId: string) {
  const me = useMe();
  const membership = me.data?.properties.find((p) => p.propertyId === propertyId);
  const role: PropertyRole | undefined = membership?.role;
  return {
    name: membership?.propertyName ?? "",
    canManage: role === "owner" || role === "admin",
    canField: role === "owner" || role === "admin" || role === "technician",
    isTechnician: role === "technician",
  };
}
