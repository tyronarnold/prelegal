// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fakeBackend, storedDocument } from "@/test/fakeBackend";
import { DocumentsModal } from "./DocumentsModal";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const pilot = storedDocument(1, { documentId: "pilot" }, { title: "Pilot Agreement: Beta LLC", updatedAt: "2026-12-03T10:00:00.000Z" });
const nda = storedDocument(2, { documentId: "mutual-nda" }, { title: "Mutual NDA: Acme", updatedAt: "2026-12-04T10:00:00.000Z" });

function renderModal(documents = [pilot, nda], signedIn: string | null = "someone@example.com") {
  const backend = fakeBackend({ signedIn, documents });
  vi.stubGlobal("fetch", backend.fetch);
  const props = {
    onClose: vi.fn(),
    onOpen: vi.fn(),
    onDeleted: vi.fn(),
    onSignedOut: vi.fn(),
  };
  render(
    <DocumentsModal
      open
      currentId={1}
      documentNames={{ pilot: "Pilot Agreement", "mutual-nda": "Mutual Non-Disclosure Agreement" }}
      {...props}
    />,
  );
  return { backend, ...props };
}

describe("DocumentsModal", () => {
  it("shows a loading state, then the documents, newest first", async () => {
    renderModal();

    expect(screen.getByRole("status", { name: "Loading your documents" })).toBeTruthy();
    const items = await screen.findAllByRole("listitem");

    expect(items.map((item) => within(item).getByText(/:/, { selector: "p.font-semibold" }).textContent)).toEqual([
      "Mutual NDA: Acme",
      "Pilot Agreement: Beta LLC",
    ]);
    expect(items[0].textContent).toContain("Mutual Non-Disclosure Agreement · Updated");
  });

  it("marks the document that is open now", async () => {
    renderModal();
    const items = await screen.findAllByRole("listitem");
    expect(items[1].textContent).toContain("Open now");
    expect(items[0].textContent).not.toContain("Open now");
  });

  it("explains when there are no documents yet", async () => {
    renderModal([]);
    expect(await screen.findByText("No saved documents yet")).toBeTruthy();
  });

  it("opens a document with its state and conversation", async () => {
    const { onOpen } = renderModal();

    fireEvent.click(await screen.findByRole("button", { name: "Open Pilot Agreement: Beta LLC" }));

    await waitFor(() => expect(onOpen).toHaveBeenCalledTimes(1));
    expect(onOpen.mock.calls[0][0]).toMatchObject({ id: 1, state: { documentId: "pilot" }, messages: [] });
  });

  it("asks before deleting, and can keep the document", async () => {
    const { backend, onDeleted } = renderModal();

    fireEvent.click(await screen.findByRole("button", { name: "Delete Pilot Agreement: Beta LLC" }));
    expect(screen.getByText("Delete?")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Keep" }));

    expect(screen.queryByText("Delete?")).toBeNull();
    expect(backend.documents.has(1)).toBe(true);
    expect(onDeleted).not.toHaveBeenCalled();
  });

  it("deletes a document once confirmed", async () => {
    const { backend, onDeleted } = renderModal();

    fireEvent.click(await screen.findByRole("button", { name: "Delete Pilot Agreement: Beta LLC" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));

    await waitFor(() => expect(onDeleted).toHaveBeenCalledWith(1));
    expect(backend.documents.has(1)).toBe(false);
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
  });

  it("reports when the user is no longer signed in", async () => {
    const { onSignedOut } = renderModal([pilot], null);

    expect((await screen.findByRole("alert")).textContent).toBe("Please sign in to continue.");
    expect(onSignedOut).toHaveBeenCalled();
  });

  it("shows why a document could not be opened", async () => {
    const { backend, onOpen } = renderModal();
    backend.documents.delete(1);

    fireEvent.click(await screen.findByRole("button", { name: "Open Pilot Agreement: Beta LLC" }));

    expect((await screen.findByRole("alert")).textContent).toBe("Document not found.");
    expect(onOpen).not.toHaveBeenCalled();
  });

  it("closes on Escape", async () => {
    const { onClose } = renderModal();
    await screen.findAllByRole("listitem");

    fireEvent.keyDown(document, { key: "Escape" });

    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
