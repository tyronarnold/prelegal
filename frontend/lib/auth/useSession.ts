import { useSyncExternalStore } from "react";
import { createSessionStore, type SessionUser } from "./session";

/** The app's session, kept in this browser's localStorage. */
export const sessionStore = createSessionStore(
  typeof window === "undefined" ? undefined : window.localStorage,
);

/**
 * The signed-in user, null when signed out, or undefined while not yet known (when prerendering
 * and hydrating, so the static HTML never assumes either state).
 */
export function useSession(): SessionUser | null | undefined {
  return useSyncExternalStore(sessionStore.subscribe, sessionStore.getSession, () => undefined);
}
