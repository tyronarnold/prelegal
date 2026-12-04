import { describe, expect, it } from "vitest";
import type { ChatMessage } from "@/lib/chat/api";
import { loadLibrary } from "@/lib/document/load";
import { initialState } from "@/lib/document/state";
import type { SavedDocument } from "./api";
import { applyTurn, hasUnsavedWork, markDeleted, markSaved, newDraft, openSaved, startOver } from "./draft";

const library = loadLibrary();
const pilot = { ...initialState(library), documentId: "pilot" };
const conversation: ChatMessage[] = [
  { role: "user", content: "A pilot agreement" },
  { role: "assistant", content: "Sure." },
];
const saved: SavedDocument = {
  id: 3,
  documentType: "pilot",
  title: "Pilot Agreement",
  createdAt: "2026-12-04T10:00:00.000Z",
  updatedAt: "2026-12-04T10:00:00.000Z",
  state: pilot,
  messages: conversation,
};

describe("newDraft", () => {
  it("starts with no document, no conversation and nothing saved", () => {
    const draft = newDraft(library);
    expect(draft).toMatchObject({ savedId: null, messages: [], version: 0, hasChanges: true });
    expect(draft.state.documentId).toBeNull();
    expect(hasUnsavedWork(draft)).toBe(false);
  });
});

describe("applyTurn", () => {
  it("records the conversation and state as unsaved changes", () => {
    const draft = applyTurn(newDraft(library), 0, conversation, pilot);
    expect(draft).toMatchObject({ messages: conversation, state: pilot, hasChanges: true });
    expect(hasUnsavedWork(draft)).toBe(true);
  });

  it("ignores a late reply to a conversation that has since been replaced", () => {
    const replaced = startOver(newDraft(library), library);
    expect(applyTurn(replaced, 0, conversation, pilot)).toBe(replaced);
  });
});

describe("openSaved", () => {
  it("opens the saved document as a new conversation with no changes", () => {
    const draft = openSaved(newDraft(library, 4), saved);
    expect(draft).toEqual({ savedId: 3, state: pilot, messages: conversation, version: 5, hasChanges: false });
    expect(hasUnsavedWork(draft)).toBe(false);
  });
});

describe("markSaved", () => {
  it("records the id and clears the changes when nothing changed during the save", () => {
    const sent = applyTurn(newDraft(library), 0, conversation, pilot);
    expect(markSaved(sent, sent, 9)).toMatchObject({ savedId: 9, hasChanges: false });
  });

  it("keeps the changes made while saving", () => {
    const sent = applyTurn(newDraft(library), 0, conversation, pilot);
    const later = applyTurn(sent, 0, [...conversation, { role: "user", content: "More" }], pilot);
    expect(markSaved(later, sent, 9)).toMatchObject({ savedId: 9, hasChanges: true });
  });

  it("changes nothing if another document was opened while saving", () => {
    const sent = applyTurn(newDraft(library), 0, conversation, pilot);
    const other = openSaved(sent, saved);
    expect(markSaved(other, sent, 9)).toBe(other);
  });
});

describe("markDeleted", () => {
  it("turns the open document back into an unsaved one when its saved copy is deleted", () => {
    const draft = openSaved(newDraft(library), saved);
    expect(markDeleted(draft, 3)).toMatchObject({ savedId: null, hasChanges: true, messages: conversation });
  });

  it("ignores other documents being deleted", () => {
    const draft = openSaved(newDraft(library), saved);
    expect(markDeleted(draft, 99)).toBe(draft);
  });
});
