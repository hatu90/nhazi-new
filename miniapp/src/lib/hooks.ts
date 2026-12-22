import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getAccessToken, getPhoneNumber } from "zmp-sdk/apis";
import { useSnackbar } from "zmp-ui";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { errorText, t } from "@/lib/i18n";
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
      // Not the close data: the period it was loaded for may be the one just closed.
      void queryClient.invalidateQueries({ predicate: (query) => !String(query.queryKey[0]).endsWith("/close") });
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

/** Local development without Zalo: the backend (with ZALO_DEV_PHONE set) accepts placeholder tokens. */
const DEV_LOGIN = import.meta.env.DEV && import.meta.env.VITE_DEV_LOGIN === "true";

/**
 * "Liên kết tài khoản": asks Zalo for the person's phone number and adds it to the signed-in account, or merges into
 * the account that already has it. Call it only from a button the person pressed, after saying why it is needed.
 */
export function useLinkPhone(onLinked?: () => void) {
  const queryClient = useQueryClient();
  const { openSnackbar } = useSnackbar();
  return useMutation({
    mutationFn: async () => {
      const accessToken = DEV_LOGIN ? "dev" : await getAccessToken();
      const phoneToken = DEV_LOGIN ? "dev" : (await getPhoneNumber()).token;
      if (!accessToken || !phoneToken) throw new ApiError(0, "PHONE_NOT_VERIFIED", "No phone number");
      await api("/api/auth/zalo/phone", { method: "POST", body: { accessToken, phoneToken } });
    },
    onSuccess: () => {
      // The account may have changed: everything on screen belongs to whichever one the Zalo login is on now.
      void queryClient.invalidateQueries();
      openSnackbar({ text: t.linkedDone, type: "success" });
      onLinked?.();
    },
    onError: (error) => openSnackbar({ text: errorText(error), type: "error" }),
  });
}
