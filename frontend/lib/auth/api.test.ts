import { describe, expect, it, vi } from "vitest";
import { authenticate, fetchCurrentUser, signOut, validateCredentials } from "./api";

function respond(status: number, body?: unknown) {
  return vi.fn<typeof fetch>(
    async () => new Response(body === undefined ? null : JSON.stringify(body), { status }),
  );
}

describe("validateCredentials", () => {
  it("needs an email and a password to sign in, and nothing more", () => {
    expect(validateCredentials("signin", "  ", "pw")).toBe("Enter your email address.");
    expect(validateCredentials("signin", "a@b.co", "")).toBe("Enter your password.");
    expect(validateCredentials("signin", "anything", "x")).toBeNull();
  });

  it("refuses passwords the backend cannot check, even to sign in", () => {
    expect(validateCredentials("signin", "a@b.co", "x".repeat(73))).toBe("Use a password of at most 72 characters.");
  });

  it("checks the email's form and the password's length to sign up", () => {
    expect(validateCredentials("signup", "not-an-email", "long enough")).toBe("Enter a valid email address.");
    expect(validateCredentials("signup", "a@b.co", "short")).toBe("Use a password of at least 8 characters.");
    expect(validateCredentials("signup", "a@b.co", "x".repeat(73))).toBe("Use a password of at most 72 characters.");
    // bcrypt counts bytes: 37 two-byte characters are too many.
    expect(validateCredentials("signup", "a@b.co", "é".repeat(37))).toMatch(/at most 72/);
    expect(validateCredentials("signup", " someone@example.com ", "long enough")).toBeNull();
  });
});

describe("fetchCurrentUser", () => {
  it("returns the signed-in user", async () => {
    const fetchImpl = respond(200, { email: "someone@example.com" });

    await expect(fetchCurrentUser(fetchImpl)).resolves.toEqual({ email: "someone@example.com" });
    expect(fetchImpl.mock.calls[0][0]).toBe("/api/auth/me");
  });

  it("returns null when nobody is signed in", async () => {
    await expect(fetchCurrentUser(respond(401, { detail: "Please sign in to continue." }))).resolves.toBeNull();
  });

  it("throws on other failures", async () => {
    await expect(fetchCurrentUser(respond(500, {}))).rejects.toThrow();
  });
});

describe("authenticate", () => {
  it.each([
    ["signin", "/api/auth/signin"],
    ["signup", "/api/auth/signup"],
  ] as const)("%s posts the trimmed email and the password to %s", async (mode, path) => {
    const fetchImpl = respond(200, { email: "someone@example.com" });

    const user = await authenticate(mode, " someone@example.com ", " pass word ", fetchImpl);

    expect(user).toEqual({ email: "someone@example.com" });
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe(path);
    expect(JSON.parse(String(init?.body))).toEqual({ email: "someone@example.com", password: " pass word " });
  });

  it("passes on why it failed", async () => {
    const fetchImpl = respond(401, { detail: "Incorrect email or password." });

    await expect(authenticate("signin", "a@b.co", "pw", fetchImpl)).rejects.toThrow("Incorrect email or password.");
  });
});

describe("signOut", () => {
  it("posts to /api/auth/signout", async () => {
    const fetchImpl = respond(204);

    await signOut(fetchImpl);

    expect(fetchImpl.mock.calls[0][0]).toBe("/api/auth/signout");
    expect(fetchImpl.mock.calls[0][1]?.method).toBe("POST");
  });
});
