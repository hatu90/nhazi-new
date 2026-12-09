import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { authorize, getAccessToken, getPhoneNumber } from "zmp-sdk/apis";
import { ApiError, clearSession, hasStoredSession, loginRequest, onSessionExpired, readSession, saveSession, type Session } from "@/lib/api";
import { errorText, t } from "@/lib/i18n";

type AuthValue = {
  signedIn: boolean;
  /** At launch: an expired session is being renewed, so it is not yet known whether the person is signed in. */
  restoring: boolean;
  busy: boolean;
  /** Asks for Zalo permissions if needed and signs in. */
  signIn: () => Promise<void>;
  signOut: () => void;
  error: string | null;
};

/** Local development without Zalo: send placeholder tokens; the backend (with ZALO_DEV_PHONE set) accepts them. */
const DEV_LOGIN = import.meta.env.DEV && import.meta.env.VITE_DEV_LOGIN === "true";

const AuthContext = createContext<AuthValue | null>(null);

async function zaloSignIn(interactive: boolean): Promise<Session> {
  if (DEV_LOGIN) return loginRequest("dev", "dev");
  if (interactive) await authorize({ scopes: ["scope.userInfo", "scope.userPhonenumber"] });
  const accessToken = await getAccessToken();
  // Zalo gives no token outside Zalo (a plain browser tab) or before the person has granted access.
  if (!accessToken) throw new Error(t.openInZalo);
  try {
    // Returning users need only the access token.
    return await loginRequest(accessToken);
  } catch (error) {
    if (!interactive || !(error instanceof ApiError) || error.code !== "PHONE_REQUIRED") throw error;
    const { token } = await getPhoneNumber();
    if (!token) throw error;
    return loginRequest(accessToken, token);
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [signedIn, setSignedIn] = useState(() => readSession() !== null);
  const [restoring, setRestoring] = useState(() => readSession() === null && hasStoredSession());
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
    (interactive: boolean): Promise<Session | null> => {
      inFlight.current ??= (async () => {
        setBusy(true);
        try {
          const session = await zaloSignIn(interactive);
          saveSession(session);
          setSignedIn(true);
          setError(null);
          return session;
        } catch (cause) {
          // Offline says nothing about the account: keep the stored session so the next launch tries again.
          if (cause instanceof ApiError && cause.status === 0) setSignedIn(false);
          else signOut();
          // Someone who did not ask to sign in should not be greeted by a sign-in error.
          setError(interactive ? errorText(cause) : null);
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
    onSessionExpired(() => login(false));
  }, [login]);

  useEffect(() => {
    if (restoring) void login(false).finally(() => setRestoring(false));
  }, [restoring, login]);

  const value = useMemo<AuthValue>(
    () => ({ signedIn, restoring, busy, error, signOut, signIn: async () => void (await login(true)) }),
    [signedIn, restoring, busy, error, signOut, login],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider.");
  return value;
}
