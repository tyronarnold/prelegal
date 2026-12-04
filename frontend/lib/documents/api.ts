/** The signed-in user's saved documents (backend/app/routers/documents.py). */

import { apiRequest, badReply, isRecord } from "@/lib/api/http";
import type { ChatMessage } from "@/lib/chat/api";
import type { ChatState } from "@/lib/document/state";

/** A saved document as the list shows it (DocumentSummary in the backend). */
export interface DocumentSummary {
  id: number;
  /** The document's id in documents.json, e.g. "mutual-nda". */
  documentType: string;
  /** e.g. "Pilot Agreement: Acme Inc & Beta LLC". */
  title: string;
  /** ISO 8601 UTC timestamps. */
  createdAt: string;
  updatedAt: string;
}

/** A saved document in full: what the chat had when it was saved. */
export interface SavedDocument extends DocumentSummary {
  state: ChatState;
  messages: ChatMessage[];
}

function toSummary(value: unknown): DocumentSummary {
  if (
    isRecord(value) &&
    typeof value.id === "number" &&
    typeof value.documentType === "string" &&
    typeof value.title === "string" &&
    typeof value.createdAt === "string" &&
    typeof value.updatedAt === "string"
  ) {
    const { id, documentType, title, createdAt, updatedAt } = value;
    return { id, documentType, title, createdAt, updatedAt };
  }
  throw badReply();
}

function toSaved(value: unknown): SavedDocument {
  const summary = toSummary(value);
  // The backend validated the state and messages when they were saved and when it read them back.
  if (isRecord(value) && isRecord(value.state) && Array.isArray(value.messages)) {
    return { ...summary, state: value.state as unknown as ChatState, messages: value.messages as ChatMessage[] };
  }
  throw badReply();
}

/** The user's documents, most recently changed first. */
export async function listDocuments(fetchImpl?: typeof fetch): Promise<DocumentSummary[]> {
  const body = await apiRequest("/api/documents", { fetchImpl });
  if (!Array.isArray(body)) throw badReply();
  return body.map(toSummary);
}

export async function getDocument(id: number, fetchImpl?: typeof fetch): Promise<SavedDocument> {
  return toSaved(await apiRequest(`/api/documents/${id}`, { fetchImpl }));
}

/** Saves a new document (id null) or replaces a saved one, returning it as saved. */
export async function saveDocument(
  id: number | null,
  draft: { state: ChatState; messages: ChatMessage[] },
  fetchImpl?: typeof fetch,
): Promise<SavedDocument> {
  const path = id === null ? "/api/documents" : `/api/documents/${id}`;
  const method = id === null ? "POST" : "PUT";
  return toSaved(await apiRequest(path, { method, body: draft, fetchImpl }));
}

export async function deleteDocument(id: number, fetchImpl?: typeof fetch): Promise<void> {
  await apiRequest(`/api/documents/${id}`, { method: "DELETE", fetchImpl });
}

/** e.g. "Dec 4, 2026, 3:05 PM" in the user's own time zone. */
export function formatSavedAt(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" });
}
