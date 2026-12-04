"use client";

import { useEffect, useRef, useState } from "react";
import { DocumentIcon, FolderIcon, TrashIcon } from "@/components/ui/icons";
import { Modal } from "@/components/ui/Modal";
import { dangerButton, errorBox, secondaryButton } from "@/components/ui/styles";
import { errorText, isSignedOutError } from "@/lib/api/http";
import {
  deleteDocument,
  formatSavedAt,
  getDocument,
  listDocuments,
  type DocumentSummary,
  type SavedDocument,
} from "@/lib/documents/api";

type ListState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; documents: DocumentSummary[] };

type Props = {
  /** The saved document now open in the editor, if any, so the list can mark it. */
  currentId: number | null;
  /** Document names by id (documents.json), to show each document's type. */
  documentNames: Record<string, string>;
  /** Called with a document once it has loaded, to open it in the editor. */
  onOpen: (document: SavedDocument) => void;
  /** Called after the user deletes a document. */
  onDeleted: (id: number) => void;
  /** Called when the backend says the user is no longer signed in. */
  onSignedOut: () => void;
};

function Skeleton() {
  return (
    <ul aria-hidden="true" className="space-y-2">
      {[0, 1, 2].map((row) => (
        <li key={row} className="flex animate-pulse items-center gap-3 rounded-xl border border-zinc-100 p-3">
          <span className="size-10 rounded-lg bg-zinc-100" />
          <span className="flex-1 space-y-2">
            <span className="block h-3 w-2/3 rounded bg-zinc-100" />
            <span className="block h-3 w-1/3 rounded bg-zinc-100" />
          </span>
        </li>
      ))}
    </ul>
  );
}

/** The user's saved documents, loaded when it mounts, with a way to open or delete each. */
function DocumentsList({ currentId, documentNames, onOpen, onDeleted, onSignedOut }: Props) {
  const [list, setList] = useState<ListState>({ status: "loading" });
  const [busyId, setBusyId] = useState<number | null>(null);
  const [confirmingId, setConfirmingId] = useState<number | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  // The latest callbacks, for requests that finish after a later render; and whether the dialog is
  // still open, so a reply that arrives after it closes (say, an Open) is ignored.
  const latest = useRef({ onOpen, onSignedOut });
  const mounted = useRef(true);
  useEffect(() => {
    latest.current = { onOpen, onSignedOut };
  });

  // Loads the list once, when the dialog opens.
  useEffect(() => {
    mounted.current = true;
    listDocuments()
      .then((documents) => mounted.current && setList({ status: "ready", documents }))
      .catch((error) => {
        if (!mounted.current) return;
        if (isSignedOutError(error)) latest.current.onSignedOut();
        setList({ status: "error", message: errorText(error) });
      });
    return () => {
      mounted.current = false;
    };
  }, []);

  async function run(id: number, action: () => Promise<void>) {
    setBusyId(id);
    setActionError(null);
    try {
      await action();
    } catch (error) {
      if (!mounted.current) return;
      if (isSignedOutError(error)) latest.current.onSignedOut();
      setActionError(errorText(error));
    } finally {
      if (mounted.current) setBusyId(null);
    }
  }

  const open = (id: number) =>
    run(id, async () => {
      const saved = await getDocument(id);
      if (mounted.current) latest.current.onOpen(saved);
    });

  const remove = (id: number) =>
    run(id, async () => {
      await deleteDocument(id);
      setConfirmingId(null);
      setList((current) =>
        current.status === "ready"
          ? { status: "ready", documents: current.documents.filter((entry) => entry.id !== id) }
          : current,
      );
      onDeleted(id);
    });

  if (list.status === "loading") {
    return (
      <div role="status" aria-label="Loading your documents">
        <Skeleton />
      </div>
    );
  }
  if (list.status === "error") {
    return (
      <p role="alert" className={errorBox}>
        {list.message}
      </p>
    );
  }
  if (list.documents.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-zinc-300 px-6 py-10 text-center">
        <span className="flex size-12 items-center justify-center rounded-full bg-brand-blue/10 text-brand-blue">
          <FolderIcon className="size-6" />
        </span>
        <p className="font-semibold text-zinc-900">No saved documents yet</p>
        <p className="max-w-xs text-sm text-zinc-500">
          Draft a document with the assistant, then choose Save to keep it here.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div aria-live="polite">
        {actionError && (
          <p role="alert" className={errorBox}>
            {actionError}
          </p>
        )}
      </div>
      <ul className="max-h-[60vh] space-y-2 overflow-y-auto pr-1">
        {list.documents.map((entry) => {
          const isCurrent = entry.id === currentId;
          const busy = busyId === entry.id;
          return (
            <li
              key={entry.id}
              className={
                "flex flex-wrap items-center gap-3 rounded-xl border p-3 transition-colors " +
                (isCurrent ? "border-brand-blue/40 bg-brand-blue/5" : "border-zinc-200 hover:border-zinc-300")
              }
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-brand-navy/5 text-brand-navy">
                <DocumentIcon className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold text-zinc-900">{entry.title}</p>
                <p className="truncate text-xs text-zinc-500">
                  {documentNames[entry.documentType] ?? entry.documentType} · Updated{" "}
                  {formatSavedAt(entry.updatedAt)}
                  {isCurrent && <span className="font-medium text-brand-blue"> · Open now</span>}
                </p>
              </div>
              {confirmingId === entry.id ? (
                <div className="flex items-center gap-2">
                  <span className="text-sm text-zinc-600">Delete?</span>
                  <button type="button" className={`${dangerButton} px-3 py-1.5`} disabled={busy} onClick={() => remove(entry.id)}>
                    {busy ? "Deleting…" : "Delete"}
                  </button>
                  <button type="button" className={`${secondaryButton} px-3 py-1.5`} disabled={busy} onClick={() => setConfirmingId(null)}>
                    Keep
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    className={`${secondaryButton} px-3 py-1.5`}
                    disabled={busyId !== null}
                    onClick={() => open(entry.id)}
                    aria-label={`Open ${entry.title}`}
                  >
                    {busy ? "Opening…" : "Open"}
                  </button>
                  <button
                    type="button"
                    className="rounded-lg p-2 text-zinc-400 transition-colors hover:bg-red-50 hover:text-red-600 focus-visible:outline-2 focus-visible:outline-red-600"
                    disabled={busyId !== null}
                    onClick={() => setConfirmingId(entry.id)}
                    aria-label={`Delete ${entry.title}`}
                  >
                    <TrashIcon className="size-4" />
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** "My documents": the signed-in user's saved documents in a dialog. */
export function DocumentsModal({ open, onClose, ...props }: Props & { open: boolean; onClose: () => void }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="My documents"
      description="Open a saved document to keep editing it or download it again."
      wide
    >
      {/* Mounted afresh on each opening, so the list is always current. */}
      <DocumentsList {...props} />
    </Modal>
  );
}
