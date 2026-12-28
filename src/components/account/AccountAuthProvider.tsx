"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { AccountApiError, accountFetch, accountJson, accessToken, clearAccessToken, signedOutEvent } from "@/lib/accountApi";

export type AccountUser = {
  id: number;
  name: string;
  email?: string | null;
  phone?: string | null;
  country?: string | null;
  avatarUrl?: string | null;
  marketingConsent?: boolean;
  status: "active" | "suspended" | "disabled";
};

type AuthState = "loading" | "authenticated" | "unauthenticated";
type AccountAuthValue = { state: AuthState; user: AccountUser | null; refresh: () => Promise<void>; signOut: () => Promise<void> };

const AccountAuthContext = createContext<AccountAuthValue | null>(null);

export function AccountAuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>("loading");
  const [user, setUser] = useState<AccountUser | null>(null);

  const refresh = useCallback(async () => {
    if (!accessToken()) {
      setUser(null);
      setState("unauthenticated");
      return;
    }

    for (let attempt = 0; ; attempt += 1) {
      try {
        const response = await accountJson<{ data: { user: AccountUser } }>("/auth/me");
        setUser(response.data.user);
        setState("authenticated");
        return;
      } catch (reason) {
        const rejected = reason instanceof AccountApiError && (reason.status === 401 || reason.status === 403);
        if (rejected) clearAccessToken();
        // A weak connection is not a reason to sign somebody out. Keep the
        // saved sign-in, try again, and only then show the signed-out header.
        if (rejected || attempt === 2) {
          setUser((current) => (rejected ? null : current));
          setState((current) => (rejected || current === "loading" ? "unauthenticated" : current));
          return;
        }
        await new Promise((resolve) => setTimeout(resolve, 1500 * (attempt + 1)));
      }
    }
  }, []);

  useEffect(() => {
    void refresh();
    const reload = () => void refresh();
    // Signing in or out in another tab, or coming back online, updates this one.
    const onStorage = (event: StorageEvent) => { if (event.key === null || event.key === "cc_access_token") reload(); };
    window.addEventListener(signedOutEvent, reload);
    window.addEventListener("online", reload);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(signedOutEvent, reload);
      window.removeEventListener("online", reload);
      window.removeEventListener("storage", onStorage);
    };
  }, [refresh]);

  const signOut = useCallback(async () => {
    try {
      await accountFetch("/account/logout", { method: "POST" });
    } catch {
      // Offline: this device is still signed out below.
    } finally {
      clearAccessToken();
      setUser(null);
      setState("unauthenticated");
    }
  }, []);

  const value = useMemo(() => ({ state, user, refresh, signOut }), [state, user, refresh, signOut]);
  return <AccountAuthContext.Provider value={value}>{children}</AccountAuthContext.Provider>;
}

export function useAccountAuth(): AccountAuthValue {
  const value = useContext(AccountAuthContext);
  if (!value) throw new Error("useAccountAuth must be rendered within AccountAuthProvider.");
  return value;
}
