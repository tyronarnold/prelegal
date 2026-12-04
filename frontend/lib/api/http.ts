/** A failed API request. `message` is safe to show the user; `status` is 0 if there was no answer. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

const TIMEOUT_MS = 20_000;
export const GENERIC_ERROR = "Something went wrong. Please try again.";
const NETWORK_ERROR = "Could not reach Prelegal. Check your connection and try again.";

/**
 * The backend's own explanation of a failure, when it gave one as a string `detail` (FastAPI's
 * validation errors give a list instead), or else `fallback`.
 */
export async function errorMessage(response: Response, fallback = GENERIC_ERROR): Promise<string> {
  const body: unknown = await response.json().catch(() => null);
  if (typeof body === "object" && body !== null && "detail" in body && typeof body.detail === "string") {
    return body.detail;
  }
  return fallback;
}

/** The error for a successful reply that is not the shape expected. */
export function badReply(): ApiError {
  return new ApiError(GENERIC_ERROR, 200);
}

/** What to tell the user about a caught error: its message, or `fallback` if it is not an Error. */
export function errorText(error: unknown, fallback = GENERIC_ERROR): string {
  return error instanceof Error ? error.message : fallback;
}

/**
 * Calls the JSON API at `path` (sending `body` as JSON when given) and returns its parsed reply,
 * or undefined for an empty one (204). Throws ApiError on failure. The sign-in cookie goes with
 * every request, as the API is on the same origin.
 */
export async function apiRequest(
  path: string,
  { method = "GET", body, fetchImpl = fetch }: { method?: string; body?: unknown; fetchImpl?: typeof fetch } = {},
): Promise<unknown> {
  let response: Response;
  try {
    response = await fetchImpl(path, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: "same-origin",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new ApiError(NETWORK_ERROR, 0);
  }

  if (!response.ok) throw new ApiError(await errorMessage(response), response.status);
  if (response.status === 204) return undefined;
  try {
    return await response.json();
  } catch {
    throw new ApiError(GENERIC_ERROR, response.status);
  }
}

/** Whether a value is a plain object, for checking the shape of API replies. */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Whether a failure means the user is no longer signed in (for example, after a server restart). */
export function isSignedOutError(error: unknown): boolean {
  return error instanceof ApiError && error.status === 401;
}
