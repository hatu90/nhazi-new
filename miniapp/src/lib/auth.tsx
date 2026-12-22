import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { getAccessToken } from "zmp-sdk/apis";
import { ApiError, clearSession, loginRequest, onSessionExpired, readSession, saveSession, type Session } from "@/lib/api";
import { errorText, t } from "@/lib/i18n";

type AuthValue = {
  signedIn: boolean;
  /** At launch: an expired session is being renewed, so it is not yet known whether the person is signed in. */
  restoring: boolean;
  busy: boolean;
  /** Signs in again, e.g. after a failed attempt at launch. */
  signIn: () => Promise<void>;
  signOut: () => void;
  error: string | null;
};

/** Local development without Zalo: send placeholder tokens; the backend (with ZALO_DEV_PHONE set) accepts them. */
const DEV_LOGIN = import.meta.env.DEV && import.meta.env.VITE_DEV_LOGIN === "true";

const AuthContext = createContext<AuthValue | null>(null);

/** Zalo's access token alone identifies the person: no permission prompt and no button to press. */
async function zaloSignIn(): Promise<Session> {
  if (DEV_LOGIN) return loginRequest("dev");
  const accessToken = await getAccessToken();
  // Zalo gives no token outside Zalo (a plain browser tab).
  if (!accessToken) throw new Error(t.openInZalo);
  return loginRequest(accessToken);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [signedIn, setSignedIn] = useState(() => readSession() !== null);
  // Signs in by itself at launch whenever there is no valid session.
  const [restoring, setRestoring] = useState(() => readSession() === null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef<Promise<Session | null> | null>(null);

  const signOut = useCallback(() => {
    clearSession();
    // The next person on this phone must not see cached data.
    queryClient.clear();
    setSignedIn(false);
  }, [queryClient]);

  const login = useCallback(
    (): Promise<Session | null> => {
      inFlight.current ??= (async () => {
        setBusy(true);
        try {
          const session = await zaloSignIn();
          saveSession(session);
          setSignedIn(true);
          setError(null);
          return session;
        } catch (cause) {
          // Offline says nothing about the account: keep the stored session so the next launch tries again.
          if (cause instanceof ApiError && cause.status === 0) setSignedIn(false);
          else signOut();
          setError(errorText(cause));
          return null;
        } finally {
          setBusy(false);
          inFlight.current = null;
        }
      })();
      return inFlight.current;
    },
    [signOut],
  );

  useEffect(() => {
    onSessionExpired(login);
  }, [login]);

  useEffect(() => {
    if (restoring) void login().finally(() => setRestoring(false));
  }, [restoring, login]);

  const value = useMemo<AuthValue>(
    () => ({ signedIn, restoring, busy, error, signOut, signIn: async () => void (await login()) }),
    [signedIn, restoring, busy, error, signOut, login],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider.");
  return value;
}
