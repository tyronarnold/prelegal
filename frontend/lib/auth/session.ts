/**
 * The signed-in user, kept in the browser's localStorage.
 *
 * This is a stand-in until the backend provides real sign up and sign in: any non-empty email and
 * password are accepted, and the password is never stored. Components reach the session only
 * through this module (and useSession), so real authentication can replace it here alone.
 */

export type SessionUser = { email: string };

export type SessionStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export const SESSION_STORAGE_KEY = "prelegal.session";

/** Returns why the credentials cannot be used to sign in, or null if they can. */
export function validateCredentials(email: string, password: string): string | null {
  if (!email.trim()) return "Enter your email address.";
  if (!password) return "Enter your password.";
  return null;
}

function parseSession(raw: string | null): SessionUser | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value === "object" && value !== null && "email" in value) {
      const { email } = value;
      if (typeof email === "string" && email.trim()) return { email };
    }
  } catch {
    // Unreadable data is treated as signed out.
  }
  return null;
}

/**
 * A session kept in `storage`, shaped for React's useSyncExternalStore. Without storage (while
 * prerendering) nobody is signed in.
 */
export function createSessionStore(storage?: SessionStorage) {
  const listeners = new Set<() => void>();
  // getSession must return the same object until the session changes, or React re-renders forever.
  let cached: { raw: string | null; user: SessionUser | null } = { raw: null, user: null };

  function notify() {
    listeners.forEach((listener) => listener());
  }

  function getSession(): SessionUser | null {
    let raw: string | null = null;
    try {
      raw = storage?.getItem(SESSION_STORAGE_KEY) ?? null;
    } catch {
      // Storage can be unavailable, for example when the browser blocks site data.
    }
    if (raw !== cached.raw) cached = { raw, user: parseSession(raw) };
    return cached.user;
  }

  /** Signs in, returning why it failed, or null on success. */
  function signIn(email: string, password: string): string | null {
    const error = validateCredentials(email, password);
    if (error) return error;
    if (!storage) return "Signing in is not available here.";
    try {
      storage.setItem(SESSION_STORAGE_KEY, JSON.stringify({ email: email.trim() }));
    } catch {
      return "Your browser blocked signing in. Allow this site to store data and try again.";
    }
    notify();
    return null;
  }

  function signOut(): void {
    try {
      storage?.removeItem(SESSION_STORAGE_KEY);
    } catch {
      // Nothing was stored, so there is nothing to clear.
    }
    notify();
  }

  function subscribe(listener: () => void): () => void {
    listeners.add(listener);
    // The storage event reports sign-ins and sign-outs made in the app's other tabs.
    const onStorage = (event: StorageEvent) => {
      if (event.key === SESSION_STORAGE_KEY || event.key === null) listener();
    };
    if (typeof window !== "undefined") window.addEventListener("storage", onStorage);
    return () => {
      listeners.delete(listener);
      if (typeof window !== "undefined") window.removeEventListener("storage", onStorage);
    };
  }

  return { getSession, signIn, signOut, subscribe };
}
