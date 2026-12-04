// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "@/components/auth/AuthContext";
import { loadLibrary, loadPdfFontCoverage } from "@/lib/document/load";
import { initialState } from "@/lib/document/state";
import { fakeBackend, storedDocument, type FakeBackendOptions } from "@/test/fakeBackend";
import { Workspace } from "./Workspace";

const library = loadLibrary();
const fontCoverage = loadPdfFontCoverage();

/** The chat state once the assistant has chosen a Pilot Agreement with Beta LLC as provider. */
function pilotState(provider = "Beta LLC") {
  const state = initialState(library);
  state.documentId = "pilot";
  state.terms.parties[1].company = provider;
  return state;
}

/** The assistant picks a Pilot Agreement on the first turn and keeps the state after that. */
function chat({ state }: { state: Record<string, unknown> }) {
  return state.documentId ? { reply: "Noted.", state } : { reply: "A Pilot Agreement it is.", state: pilotState() };
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function renderWorkspace(options: FakeBackendOptions = {}) {
  const backend = fakeBackend({ chat, ...options });
  vi.stubGlobal("fetch", backend.fetch);
  render(
    <AuthProvider>
      <Workspace library={library} fontCoverage={fontCoverage} />
    </AuthProvider>,
  );
  // Wait until the page knows whether anyone is signed in.
  await screen.findByRole("button", { name: options.signedIn ? /someone@example.com/ : "Sign in" });
  return backend;
}

async function sendMessage(text: string) {
  fireEvent.change(screen.getByLabelText("Your message"), { target: { value: text } });
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
  await waitFor(() => expect(screen.getByRole("button", { name: "Send" })).toBeTruthy());
}

const preview = () => screen.findByRole("heading", { name: "Pilot Agreement", level: 2 });

describe("Workspace", () => {
  it("lets a visitor draft a document, with the draft disclaimer, before signing in", async () => {
    await renderWorkspace();
    expect(screen.getByText("Documents I can draft")).toBeTruthy();
    expect(screen.getByRole("contentinfo").textContent).toContain("not legal advice");

    await sendMessage("I need a pilot agreement with Beta LLC.");

    await preview();
    expect(screen.getByRole("note").textContent).toContain("Draft for legal review.");
    expect(screen.getByRole("button", { name: "Sign in to save" })).toBeTruthy();
  });

  it("saves the document once the visitor signs in to save it", async () => {
    const backend = await renderWorkspace({ users: { "someone@example.com": "correct horse" } });
    await sendMessage("I need a pilot agreement.");
    await preview();

    fireEvent.click(screen.getByRole("button", { name: "Sign in to save" }));
    const dialog = screen.getByRole("dialog");
    expect(dialog.textContent).toContain("Sign in or create an account to save your document.");
    fireEvent.change(within(dialog).getByLabelText("Email"), { target: { value: "someone@example.com" } });
    fireEvent.change(within(dialog).getByLabelText("Password"), { target: { value: "correct horse" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Sign in" }));

    expect(await screen.findByRole("button", { name: "Saved" })).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
    const [saved] = backend.documents.values();
    expect(saved.state).toMatchObject({ documentId: "pilot" });
    expect(saved.messages).toEqual([
      { role: "user", content: "I need a pilot agreement." },
      { role: "assistant", content: "A Pilot Agreement it is." },
    ]);
  });

  it("saves changes to a saved document in place", async () => {
    const backend = await renderWorkspace({ signedIn: "someone@example.com" });
    await sendMessage("I need a pilot agreement.");
    await preview();

    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByRole("button", { name: "Saved" });
    await sendMessage("The customer is Acme.");
    fireEvent.click(await screen.findByRole("button", { name: "Save changes" }));
    await screen.findByRole("button", { name: "Saved" });

    expect(backend.requests.filter((r) => r.path.startsWith("/api/documents")).map((r) => `${r.method} ${r.path}`)).toEqual([
      "POST /api/documents",
      "PUT /api/documents/1",
    ]);
    expect(backend.documents.get(1)?.messages).toHaveLength(4);
  });

  it("reopens a saved document from My documents, conversation and all", async () => {
    const messages = [
      { role: "user", content: "Pilot with Globex please." },
      { role: "assistant", content: "Done: Globex is the provider." },
    ];
    await renderWorkspace({
      signedIn: "someone@example.com",
      documents: [storedDocument(5, pilotState("Globex") as never, { title: "Pilot Agreement: Globex", messages })],
    });

    fireEvent.click(screen.getByRole("button", { name: /someone@example.com/ }));
    fireEvent.click(screen.getByRole("button", { name: "My documents" }));
    fireEvent.click(await screen.findByRole("button", { name: "Open Pilot Agreement: Globex" }));

    await preview();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByText("Done: Globex is the provider.")).toBeTruthy();
    expect(screen.getAllByText("Globex").length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Saved" })).toBeTruthy();
  });

  it("asks before New document throws away unsaved work", async () => {
    await renderWorkspace();
    await sendMessage("I need a pilot agreement.");
    await preview();
    const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);

    fireEvent.click(screen.getByRole("button", { name: /New document/ }));
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(screen.getByText("A Pilot Agreement it is.")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /New document/ }));
    expect(screen.getByText("Documents I can draft")).toBeTruthy();
    expect(screen.queryByText("A Pilot Agreement it is.")).toBeNull();
  });

  it("starts a new document without asking when there is nothing to lose", async () => {
    await renderWorkspace();
    const confirm = vi.spyOn(window, "confirm");

    fireEvent.click(screen.getByRole("button", { name: /New document/ }));

    expect(confirm).not.toHaveBeenCalled();
    expect(screen.getByText("Documents I can draft")).toBeTruthy();
  });

  it("clears the document from the screen on sign out", async () => {
    const backend = await renderWorkspace({ signedIn: "someone@example.com" });
    await sendMessage("I need a pilot agreement.");
    fireEvent.click(await screen.findByRole("button", { name: "Save" }));
    await screen.findByRole("button", { name: "Saved" });

    fireEvent.click(screen.getByRole("button", { name: /someone@example.com/ }));
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));

    await screen.findByRole("button", { name: "Sign in" });
    expect(screen.getByText("Documents I can draft")).toBeTruthy();
    expect(backend.signedIn).toBeNull();
  });

  it("asks the user to sign in again when their session has ended", async () => {
    const backend = await renderWorkspace({ signedIn: "someone@example.com", users: { "someone@example.com": "correct horse" } });
    await sendMessage("I need a pilot agreement.");
    await preview();
    backend.expireSession();

    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    const dialog = await screen.findByRole("dialog");
    expect(dialog.textContent).toContain("Your session has ended.");
    expect(screen.getByRole("button", { name: "Sign in to save" })).toBeTruthy();
  });

  it("saves afresh when the saved copy has gone", async () => {
    const backend = await renderWorkspace({ signedIn: "someone@example.com" });
    await sendMessage("I need a pilot agreement.");
    fireEvent.click(await screen.findByRole("button", { name: "Save" }));
    await screen.findByRole("button", { name: "Saved" });
    backend.documents.clear();
    await sendMessage("More changes.");

    fireEvent.click(await screen.findByRole("button", { name: "Save changes" }));

    await screen.findByRole("button", { name: "Saved" });
    expect([...backend.documents.keys()]).toEqual([2]);
    expect(backend.documents.get(2)?.messages).toHaveLength(4);
  });

  it("shows why a save failed", async () => {
    const backend = await renderWorkspace({ signedIn: "someone@example.com" });
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) =>
      String(input) === "/api/documents" && init?.method === "POST"
        ? new Response(JSON.stringify({ detail: "The database is unavailable." }), { status: 503 })
        : backend.fetch(input, init),
    );
    await sendMessage("I need a pilot agreement.");

    fireEvent.click(await screen.findByRole("button", { name: "Save" }));

    expect((await screen.findByRole("alert")).textContent).toBe("The database is unavailable.");
    expect(screen.getByRole("button", { name: "Save" })).toBeTruthy();
  });
});
