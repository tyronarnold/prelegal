/**
 * An in-memory stand-in for the Prelegal API (backend/app/routers), for component and integration
 * tests. Install it with vi.stubGlobal("fetch", backend.fetch). It follows the real API's paths,
 * status codes and error details, and a cookie-like "signed in" flag.
 */

type Json = unknown;

/** A request body as the fake reads it: whatever JSON the client sent. */
type Body = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

interface StoredDocument {
  id: number;
  documentType: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  state: Record<string, unknown>;
  messages: unknown[];
}

export interface FakeBackendOptions {
  /** Registered accounts: email → password. */
  users?: Record<string, string>;
  /** Who is signed in when the page loads. */
  signedIn?: string | null;
  /** Answers POST /api/chat: given the request body, the reply and new state. */
  chat?: (body: { messages: unknown[]; state: Record<string, unknown> }) => { reply: string; state: Json };
  /** Documents the signed-in user already has. */
  documents?: StoredDocument[];
}

export function fakeBackend(options: FakeBackendOptions = {}) {
  const users = new Map(Object.entries(options.users ?? {}));
  const documents = new Map<number, StoredDocument>((options.documents ?? []).map((doc) => [doc.id, doc]));
  let signedIn = options.signedIn ?? null;
  let nextId = Math.max(0, ...documents.keys()) + 1;
  let clock = 0;
  const requests: { method: string; path: string; body: Json }[] = [];

  const reply = (status: number, body?: Json) =>
    new Response(body === undefined ? null : JSON.stringify(body), {
      status,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    });
  const detail = (status: number, message: string) => reply(status, { detail: message });
  const now = () => new Date(Date.UTC(2026, 11, 4, 12, 0, clock++)).toISOString();

  function save(id: number, body: { state: Record<string, unknown>; messages: unknown[] }, createdAt: string) {
    const doc: StoredDocument = {
      id,
      documentType: String(body.state.documentId),
      title: `Saved ${String(body.state.documentId)}`,
      createdAt,
      updatedAt: now(),
      state: body.state,
      messages: body.messages,
    };
    documents.set(id, doc);
    return doc;
  }

  async function handle(method: string, path: string, body: Body): Promise<Response> {
    if (path === "/api/auth/me") return signedIn ? reply(200, { email: signedIn }) : detail(401, "Please sign in to continue.");
    if (path === "/api/auth/signup") {
      if (users.has(body.email)) return detail(409, "An account with this email already exists. Sign in instead.");
      users.set(body.email, body.password);
      signedIn = body.email;
      return reply(201, { email: body.email });
    }
    if (path === "/api/auth/signin") {
      if (users.get(body.email) !== body.password) return detail(401, "Incorrect email or password.");
      signedIn = body.email;
      return reply(200, { email: body.email });
    }
    if (path === "/api/auth/signout") {
      signedIn = null;
      return reply(204);
    }
    if (path === "/api/chat") {
      if (!options.chat) return detail(503, "The AI assistant is not set up yet.");
      return reply(200, options.chat(body as Parameters<NonNullable<typeof options.chat>>[0]));
    }

    if (!path.startsWith("/api/documents")) return detail(404, "Not Found");
    if (!signedIn) return detail(401, "Please sign in to continue.");
    const id = Number(path.split("/")[3]);
    if (path === "/api/documents") {
      if (method === "GET") {
        const list = [...documents.values()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
        return reply(
          200,
          list.map(({ id, documentType, title, createdAt, updatedAt }) => ({ id, documentType, title, createdAt, updatedAt })),
        );
      }
      return reply(201, save(nextId++, body as Parameters<typeof save>[1], now()));
    }
    const existing = documents.get(id);
    if (!existing) return detail(404, "Document not found.");
    if (method === "GET") return reply(200, existing);
    if (method === "PUT") return reply(200, save(id, body as Parameters<typeof save>[1], existing.createdAt));
    documents.delete(id);
    return reply(204);
  }

  const fetch = async (input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> => {
    const method = init.method ?? "GET";
    const path = String(input);
    const body = typeof init.body === "string" ? JSON.parse(init.body) : undefined;
    requests.push({ method, path, body });
    return handle(method, path, body);
  };

  return {
    fetch,
    requests,
    documents,
    /** Ends the session on the server, as a restart would. */
    expireSession: () => {
      signedIn = null;
    },
    get signedIn() {
      return signedIn;
    },
  };
}

export type FakeBackend = ReturnType<typeof fakeBackend>;

/** A saved document as the fake (and real) API stores it. */
export function storedDocument(id: number, state: Record<string, unknown>, extra: Partial<StoredDocument> = {}): StoredDocument {
  return {
    id,
    documentType: String(state.documentId),
    title: `Document ${id}`,
    createdAt: "2026-12-01T10:00:00.000Z",
    updatedAt: "2026-12-01T10:00:00.000Z",
    state,
    messages: [],
    ...extra,
  };
}
