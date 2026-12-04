"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import * as authApi from "@/lib/auth/api";
import type { AuthMode, AuthUser } from "@/lib/auth/api";

export type AuthState = {
  /** The signed-in user, null when signed out, or undefined until the backend has said which. */
  user: AuthUser | null | undefined;
  /** Signs in or signs up. Rejects with an ApiError whose message can be shown to the user. */
  authenticate: (mode: AuthMode, email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  /** Records that the backend no longer knows the user (a request answered 401). */
  markSignedOut: () => void;
};

const AuthContext = createContext<AuthState | null>(null);

/** Holds who is signed in for the whole app, asking the backend once when the page loads. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    authApi
      .fetchCurrentUser()
      .catch(() => null) // Without an answer, treat the user as signed out; they can sign in again.
      .then((current) => {
        if (!cancelled) setUser(current);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const authenticate = useCallback(
    async (mode: AuthMode, email: string, password: string) => {
      setUser(await authApi.authenticate(mode, email, password));
    },
    [],
  );

  const signOut = useCallback(async () => {
    try {
      await authApi.signOut();
    } finally {
      // Even if the request failed, stop showing the user's documents on this screen.
      setUser(null);
    }
  }, []);

  const markSignedOut = useCallback(() => setUser(null), []);

  const value = useMemo(
    () => ({ user, authenticate, signOut, markSignedOut }),
    [user, authenticate, signOut, markSignedOut],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/** Who is signed in, and the ways to change that. Must be used inside AuthProvider. */
export function useAuth(): AuthState {
  const auth = useContext(AuthContext);
  if (auth === null) throw new Error("useAuth must be used inside AuthProvider.");
  return auth;
}
