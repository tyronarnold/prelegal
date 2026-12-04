import type { ChatMessage } from "@/lib/chat/api";
import type { DocumentLibrary } from "@/lib/document/library";
import { initialState, type ChatState } from "@/lib/document/state";
import type { SavedDocument } from "./api";

/** The document open in the editor, and how it stands against its saved copy. */
export interface Draft {
  /** The saved copy's id, or null until it is first saved. */
  savedId: number | null;
  state: ChatState;
  /** The conversation, oldest first (the greeting is not part of it). */
  messages: ChatMessage[];
  /** Goes up each time a different conversation is loaded, so the chat starts over with it. */
  version: number;
  /** Whether it differs from its saved copy. Always true before the first save. */
  hasChanges: boolean;
}

export function newDraft(library: DocumentLibrary, version = 0): Draft {
  return { savedId: null, state: initialState(library), messages: [], version, hasChanges: true };
}

/** A saved document, opened in the editor in place of `previous`. */
export function openSaved(previous: Draft, saved: SavedDocument): Draft {
  return {
    savedId: saved.id,
    state: saved.state,
    messages: saved.messages,
    version: previous.version + 1,
    hasChanges: false,
  };
}

/** Starts a new, empty document in place of `previous`. */
export function startOver(previous: Draft, library: DocumentLibrary): Draft {
  return newDraft(library, previous.version + 1);
}

/**
 * Records a completed chat turn. A turn that began in a conversation since replaced (`version`
 * no longer current) is dropped, so a late reply never lands in another document.
 */
export function applyTurn(draft: Draft, version: number, messages: ChatMessage[], state: ChatState): Draft {
  if (version !== draft.version) return draft;
  return { ...draft, messages, state, hasChanges: true };
}

/**
 * Records that `sent` (a past value of the draft) was saved with id `savedId`. If the draft has
 * changed since `sent` was taken, it still has changes to save; if another document has been
 * opened meanwhile, nothing changes.
 */
export function markSaved(draft: Draft, sent: Draft, savedId: number): Draft {
  if (draft.version !== sent.version) return draft;
  const changedSince = draft.state !== sent.state || draft.messages !== sent.messages;
  return { ...draft, savedId, hasChanges: changedSince };
}

/** The saved copy was deleted: the draft stays open and can be saved again as a new document. */
export function markDeleted(draft: Draft, id: number): Draft {
  return draft.savedId === id ? { ...draft, savedId: null, hasChanges: true } : draft;
}

/** Whether leaving the draft would lose work: it has a conversation not yet saved. */
export function hasUnsavedWork(draft: Draft): boolean {
  return draft.hasChanges && draft.messages.length > 0;
}
