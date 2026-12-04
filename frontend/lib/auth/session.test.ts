import { describe, expect, it, vi } from "vitest";
import {
  createSessionStore,
  SESSION_STORAGE_KEY,
  validateCredentials,
  type SessionStorage,
} from "./session";

/** An in-memory stand-in for localStorage (the tests run in Node, which has none). */
function memoryStorage(initial: Record<string, string> = {}): SessionStorage & {
  data: Map<string, string>;
} {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  };
}

describe("validateCredentials", () => {
  it("accepts any non-empty email and password", () => {
    expect(validateCredentials("someone@example.com", "x")).toBeNull();
    expect(validateCredentials("not-an-email", "anything")).toBeNull();
  });

  it("requires an email", () => {
    expect(validateCredentials("", "secret")).toMatch(/email/i);
    expect(validateCredentials("   ", "secret")).toMatch(/email/i);
  });

  it("requires a password", () => {
    expect(validateCredentials("someone@example.com", "")).toMatch(/password/i);
  });
});

describe("createSessionStore", () => {
  it("starts signed out", () => {
    expect(createSessionStore(memoryStorage()).getSession()).toBeNull();
  });

  it("signs in with the trimmed email and never stores the password", () => {
    const storage = memoryStorage();
    const store = createSessionStore(storage);

    expect(store.signIn("  someone@example.com ", "hunter2")).toBeNull();

    expect(store.getSession()).toEqual({ email: "someone@example.com" });
    expect(storage.data.get(SESSION_STORAGE_KEY)).not.toContain("hunter2");
  });

  it("keeps the session for a later page load (a new store on the same storage)", () => {
    const storage = memoryStorage();
    createSessionStore(storage).signIn("someone@example.com", "pw");

    expect(createSessionStore(storage).getSession()).toEqual({ email: "someone@example.com" });
  });

  it("rejects invalid credentials without signing in", () => {
    const store = createSessionStore(memoryStorage());

    expect(store.signIn("someone@example.com", "")).toMatch(/password/i);
    expect(store.getSession()).toBeNull();
  });

  it("signs out", () => {
    const store = createSessionStore(memoryStorage());
    store.signIn("someone@example.com", "pw");

    store.signOut();

    expect(store.getSession()).toBeNull();
  });

  it("treats unreadable or incomplete stored sessions as signed out", () => {
    for (const raw of ["not json", "null", "42", "{}", '{"email":""}', '{"email":7}']) {
      const store = createSessionStore(memoryStorage({ [SESSION_STORAGE_KEY]: raw }));
      expect(store.getSession()).toBeNull();
    }
  });

  it("returns the same object until the session changes", () => {
    const store = createSessionStore(memoryStorage());
    store.signIn("someone@example.com", "pw");

    const first = store.getSession();
    expect(store.getSession()).toBe(first);

    store.signIn("other@example.com", "pw");
    expect(store.getSession()).not.toBe(first);
  });

  it("notifies subscribers when signing in and out, until they unsubscribe", () => {
    const store = createSessionStore(memoryStorage());
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);

    store.signIn("someone@example.com", "pw");
    store.signOut();
    expect(listener).toHaveBeenCalledTimes(2);

    unsubscribe();
    store.signIn("someone@example.com", "pw");
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it("does not notify subscribers when sign in is rejected", () => {
    const store = createSessionStore(memoryStorage());
    const listener = vi.fn();
    store.subscribe(listener);

    store.signIn("", "");

    expect(listener).not.toHaveBeenCalled();
  });

  it("reports when storage refuses the session", () => {
    const storage = memoryStorage();
    storage.setItem = () => {
      throw new Error("QuotaExceededError");
    };
    const store = createSessionStore(storage);

    expect(store.signIn("someone@example.com", "pw")).toMatch(/blocked/i);
    expect(store.getSession()).toBeNull();
  });

  it("has nobody signed in without storage (while prerendering)", () => {
    const store = createSessionStore();

    expect(store.getSession()).toBeNull();
    expect(store.signIn("someone@example.com", "pw")).not.toBeNull();
  });
});
