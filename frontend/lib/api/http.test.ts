import { describe, expect, it, vi } from "vitest";
import { ApiError, apiRequest, isSignedOutError } from "./http";

function respond(status: number, body?: unknown) {
  return vi.fn<typeof fetch>(
    async () => new Response(body === undefined ? null : JSON.stringify(body), { status }),
  );
}

describe("apiRequest", () => {
  it("sends JSON bodies with the method and same-origin credentials", async () => {
    const fetchImpl = respond(200, { ok: true });

    await apiRequest("/api/things", { method: "POST", body: { a: 1 }, fetchImpl });

    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe("/api/things");
    expect(init?.method).toBe("POST");
    expect(init?.credentials).toBe("same-origin");
    expect(init?.headers).toEqual({ "Content-Type": "application/json" });
    expect(JSON.parse(String(init?.body))).toEqual({ a: 1 });
  });

  it("sends GET requests without a body", async () => {
    const fetchImpl = respond(200, []);

    await apiRequest("/api/things", { fetchImpl });

    const [, init] = fetchImpl.mock.calls[0];
    expect(init?.method).toBe("GET");
    expect(init?.body).toBeUndefined();
  });

  it("returns the parsed reply, or undefined for 204", async () => {
    await expect(apiRequest("/x", { fetchImpl: respond(200, { a: 1 }) })).resolves.toEqual({ a: 1 });
    await expect(apiRequest("/x", { fetchImpl: respond(204) })).resolves.toBeUndefined();
  });

  it("throws the backend's explanation with the status", async () => {
    const result = apiRequest("/x", { fetchImpl: respond(409, { detail: "Email taken." }) });

    await expect(result).rejects.toThrow("Email taken.");
    await expect(result).rejects.toMatchObject({ status: 409 });
  });

  it("gives a general message for validation errors and unreadable replies", async () => {
    await expect(apiRequest("/x", { fetchImpl: respond(422, { detail: [{ msg: "bad" }] }) })).rejects.toThrow(
      "Something went wrong. Please try again.",
    );
    const notJson = vi.fn<typeof fetch>(async () => new Response("<html>", { status: 200 }));
    await expect(apiRequest("/x", { fetchImpl: notJson })).rejects.toThrow("Something went wrong");
  });

  it("explains when the backend cannot be reached", async () => {
    const offline = vi.fn<typeof fetch>(async () => {
      throw new TypeError("Failed to fetch");
    });

    const result = apiRequest("/x", { fetchImpl: offline });

    await expect(result).rejects.toThrow("Could not reach Prelegal");
    await expect(result).rejects.toMatchObject({ status: 0 });
  });
});

describe("isSignedOutError", () => {
  it("is true only for 401 API errors", () => {
    expect(isSignedOutError(new ApiError("Please sign in.", 401))).toBe(true);
    expect(isSignedOutError(new ApiError("Not found.", 404))).toBe(false);
    expect(isSignedOutError(new Error("401"))).toBe(false);
  });
});
