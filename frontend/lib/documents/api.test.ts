import { describe, expect, it, vi } from "vitest";
import { deleteDocument, formatSavedAt, getDocument, listDocuments, saveDocument } from "./api";

const summary = {
  id: 7,
  documentType: "pilot",
  title: "Pilot Agreement: Beta LLC",
  createdAt: "2026-12-04T10:00:00.000Z",
  updatedAt: "2026-12-04T11:00:00.000Z",
};
const state = { documentId: "pilot", nda: {}, terms: { values: {}, parties: [] } };
const messages = [{ role: "user", content: "A pilot please" }];

function respond(status: number, body?: unknown) {
  return vi.fn<typeof fetch>(
    async () => new Response(body === undefined ? null : JSON.stringify(body), { status }),
  );
}

describe("listDocuments", () => {
  it("returns the summaries", async () => {
    await expect(listDocuments(respond(200, [summary]))).resolves.toEqual([summary]);
  });

  it("rejects replies of the wrong shape", async () => {
    await expect(listDocuments(respond(200, { documents: [] }))).rejects.toThrow("Something went wrong");
    await expect(listDocuments(respond(200, [{ id: "7" }]))).rejects.toThrow("Something went wrong");
  });

  it("passes on a 401 so the caller can ask the user to sign in", async () => {
    await expect(listDocuments(respond(401, { detail: "Please sign in to continue." }))).rejects.toMatchObject({
      status: 401,
    });
  });
});

describe("getDocument", () => {
  it("returns the document with its state and conversation", async () => {
    const fetchImpl = respond(200, { ...summary, state, messages });

    await expect(getDocument(7, fetchImpl)).resolves.toEqual({ ...summary, state, messages });
    expect(fetchImpl.mock.calls[0][0]).toBe("/api/documents/7");
  });

  it("passes on the backend's explanation for a damaged document", async () => {
    const fetchImpl = respond(500, { detail: "This document could not be opened." });

    await expect(getDocument(7, fetchImpl)).rejects.toThrow("This document could not be opened.");
  });

  it("rejects a reply without the state", async () => {
    await expect(getDocument(7, respond(200, summary))).rejects.toThrow("Something went wrong");
  });
});

describe("saveDocument", () => {
  it("creates a new document with POST", async () => {
    const fetchImpl = respond(201, { ...summary, state, messages });

    await saveDocument(null, { state: state as never, messages: messages as never }, fetchImpl);

    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe("/api/documents");
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual({ state, messages });
  });

  it("updates a saved document with PUT", async () => {
    const fetchImpl = respond(200, { ...summary, state, messages });

    const saved = await saveDocument(7, { state: state as never, messages: messages as never }, fetchImpl);

    expect(fetchImpl.mock.calls[0][0]).toBe("/api/documents/7");
    expect(fetchImpl.mock.calls[0][1]?.method).toBe("PUT");
    expect(saved.id).toBe(7);
  });
});

describe("deleteDocument", () => {
  it("sends DELETE", async () => {
    const fetchImpl = respond(204);

    await deleteDocument(7, fetchImpl);

    expect(fetchImpl.mock.calls[0][0]).toBe("/api/documents/7");
    expect(fetchImpl.mock.calls[0][1]?.method).toBe("DELETE");
  });
});

describe("formatSavedAt", () => {
  it("formats a timestamp, and gives nothing for an invalid one", () => {
    expect(formatSavedAt("2026-12-04T11:00:00.000Z")).toMatch(/Dec \d, 2026/);
    expect(formatSavedAt("not a date")).toBe("");
  });
});
