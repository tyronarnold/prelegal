/**
 * Sign up, sign in and sign out (backend/app/routers/auth.py). The backend keeps the sign-in in
 * an HttpOnly cookie that scripts cannot read, so the browser learns who is signed in by asking.
 */

import { apiRequest, badReply, isRecord, isSignedOutError } from "@/lib/api/http";

export type AuthUser = { email: string };

/** The same rules as the backend's (MIN_PASSWORD_LENGTH and MAX_PASSWORD_BYTES). */
export const MIN_PASSWORD_LENGTH = 8;
export const MAX_PASSWORD_BYTES = 72;

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export type AuthMode = "signin" | "signup";

/** Why these details cannot be sent, or null if they can. Sign-in skips the sign-up rules. */
export function validateCredentials(mode: AuthMode, email: string, password: string): string | null {
  if (!email.trim()) return "Enter your email address.";
  if (!password) return "Enter your password.";
  // The backend refuses longer passwords for sign-in too (bcrypt reads only 72 bytes).
  if (new TextEncoder().encode(password).length > MAX_PASSWORD_BYTES) {
    return `Use a password of at most ${MAX_PASSWORD_BYTES} characters.`;
  }
  if (mode === "signin") return null;
  if (!EMAIL.test(email.trim())) return "Enter a valid email address.";
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `Use a password of at least ${MIN_PASSWORD_LENGTH} characters.`;
  }
  return null;
}

function toUser(body: unknown): AuthUser {
  if (isRecord(body) && typeof body.email === "string") return { email: body.email };
  throw badReply();
}

/** The signed-in user, or null if nobody is signed in. */
export async function fetchCurrentUser(fetchImpl?: typeof fetch): Promise<AuthUser | null> {
  try {
    return toUser(await apiRequest("/api/auth/me", { fetchImpl }));
  } catch (error) {
    if (isSignedOutError(error)) return null;
    throw error;
  }
}

/** Signs in, or creates an account and signs in to it. Throws ApiError if that fails. */
export async function authenticate(
  mode: AuthMode,
  email: string,
  password: string,
  fetchImpl?: typeof fetch,
): Promise<AuthUser> {
  const body = { email: email.trim(), password };
  return toUser(await apiRequest(`/api/auth/${mode}`, { method: "POST", body, fetchImpl }));
}

export async function signOut(fetchImpl?: typeof fetch): Promise<void> {
  await apiRequest("/api/auth/signout", { method: "POST", fetchImpl });
}
