"use client";

import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/components/auth/AuthContext";
import { AuthModal } from "@/components/auth/AuthModal";
import { DocumentCreator } from "@/components/document/DocumentCreator";
import { DocumentsModal } from "@/components/documents/DocumentsModal";
import { SaveDocumentButton } from "@/components/documents/SaveDocumentButton";
import { AppFooter } from "@/components/layout/AppFooter";
import { AppHeader } from "@/components/layout/AppHeader";
import { errorBox } from "@/components/ui/styles";
import { ApiError, errorText, isSignedOutError } from "@/lib/api/http";
import type { AuthMode } from "@/lib/auth/api";
import type { ChatMessage } from "@/lib/chat/api";
import type { DocumentLibrary } from "@/lib/document/library";
import type { CodePointRanges } from "@/lib/document/pdfFont";
import type { ChatState } from "@/lib/document/state";
import { saveDocument, type SavedDocument } from "@/lib/documents/api";
import {
  applyTurn,
  hasUnsavedWork,
  markDeleted,
  markSaved,
  newDraft,
  openSaved,
  startOver,
  type Draft,
} from "@/lib/documents/draft";

type Dialog =
  | { kind: "auth"; mode: AuthMode; reason?: string; thenSave?: boolean }
  | { kind: "documents" }
  | null;

const DISCARD_PROMPT = "You have unsaved changes to this document. Leave it without saving?";

/**
 * The whole signed-in-or-not app: the header, the document being drafted, and the dialogs for
 * signing in and for the user's saved documents. It holds the open document (the draft), so the
 * header and dialogs can save, open or replace it.
 */
export function Workspace({ library, fontCoverage }: { library: DocumentLibrary; fontCoverage: CodePointRanges }) {
  const { user, signOut, markSignedOut } = useAuth();
  const [draft, setDraft] = useState<Draft>(() => newDraft(library));
  const [dialog, setDialog] = useState<Dialog>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const documentNames = useMemo(
    () => Object.fromEntries(library.catalog.map((entry) => [entry.id, entry.name])),
    [library],
  );

  // Warn before closing or reloading the tab with a conversation that is not saved.
  const unsaved = hasUnsavedWork(draft);
  useEffect(() => {
    if (!unsaved) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved]);

  /** Whether it is fine to leave the open document: it has no unsaved work, or the user agrees. */
  const confirmDiscard = () => !hasUnsavedWork(draft) || window.confirm(DISCARD_PROMPT);

  /** Replaces the open document, after checking with the user if that would lose work. */
  function replaceDraft(next: (current: Draft) => Draft): boolean {
    if (!confirmDiscard()) return false;
    setDraft(next);
    setSaveError(null);
    return true;
  }

  function handleTurn(version: number, messages: ChatMessage[], state: ChatState) {
    setDraft((current) => applyTurn(current, version, messages, state));
  }

  async function save(sent: Draft = draft) {
    if (sent.state.documentId === null || saving) return;
    setSaving(true);
    setSaveError(null);
    const body = { state: sent.state, messages: sent.messages };
    try {
      let saved: SavedDocument;
      try {
        saved = await saveDocument(sent.savedId, body);
      } catch (error) {
        // The saved copy is gone (deleted elsewhere, or the server restarted and the user signed in
        // again): save the document afresh rather than failing every time.
        if (sent.savedId === null || !(error instanceof ApiError && error.status === 404)) throw error;
        saved = await saveDocument(null, body);
      }
      setDraft((current) => markSaved(current, sent, saved.id));
    } catch (error) {
      if (isSignedOutError(error)) {
        signInAgain("Your session has ended. Sign in again to save your document.", true);
      } else {
        setSaveError(errorText(error, "Your document could not be saved."));
      }
    } finally {
      setSaving(false);
    }
  }

  function handleOpen(saved: SavedDocument) {
    if (replaceDraft((current) => openSaved(current, saved))) setDialog(null);
  }

  /** Asks the user to sign in, saying why; with `thenSave`, the document is saved once they have. */
  function askToSignIn(reason: string, thenSave = false) {
    setDialog({ kind: "auth", mode: "signin", reason, thenSave });
  }

  /** The backend no longer knows the user: record that, and ask them to sign in again. */
  function signInAgain(reason: string, thenSave = false) {
    markSignedOut();
    askToSignIn(reason, thenSave);
  }

  async function handleSignOut() {
    if (!confirmDiscard()) return;
    setDialog(null);
    await signOut();
    // Signing out leaves no one's document on screen.
    setDraft((current) => startOver(current, library));
    setSaveError(null);
  }

  const closeDialog = () => setDialog(null);

  return (
    <>
      <AppHeader
        user={user}
        onNewDocument={() => replaceDraft((current) => startOver(current, library))}
        onOpenDocuments={() => setDialog({ kind: "documents" })}
        onSignIn={() => setDialog({ kind: "auth", mode: "signin" })}
        onSignUp={() => setDialog({ kind: "auth", mode: "signup" })}
        onSignOut={() => void handleSignOut()}
      />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">
        <div className="mb-8 max-w-3xl space-y-2">
          <p className="text-sm font-semibold tracking-wide text-brand-blue uppercase">AI-assisted drafting</p>
          <h1 className="text-3xl font-bold tracking-tight text-brand-navy sm:text-4xl">Legal Document Creator</h1>
          <p className="text-zinc-600">
            Tell the assistant what you need and it will pick the right agreement, then fill in the terms and both
            parties&apos; details. The agreement updates as you chat; save it to your account and download it as a PDF.
          </p>
        </div>

        {saveError && (
          <p role="alert" className={`${errorBox} mb-4`}>
            {saveError}
          </p>
        )}

        <DocumentCreator
          library={library}
          fontCoverage={fontCoverage}
          state={draft.state}
          initialMessages={draft.messages}
          chatKey={draft.version}
          onTurn={(messages, state) => handleTurn(draft.version, messages, state)}
          actions={
            user !== undefined && (
              <SaveDocumentButton
                signedIn={user !== null}
                isSaved={draft.savedId !== null}
                hasChanges={draft.hasChanges}
                saving={saving}
                onSave={() => void save()}
                onSignIn={() => askToSignIn("Sign in or create an account to save your document.", true)}
              />
            )
          }
        />
      </main>

      <AppFooter attribution={library.attribution} />

      <AuthModal
        open={dialog?.kind === "auth"}
        onClose={closeDialog}
        onSignedIn={() => {
          const thenSave = dialog?.kind === "auth" && dialog.thenSave;
          closeDialog();
          if (thenSave) void save();
        }}
        initialMode={dialog?.kind === "auth" ? dialog.mode : "signin"}
        reason={dialog?.kind === "auth" ? dialog.reason : undefined}
      />

      <DocumentsModal
        open={dialog?.kind === "documents" && user != null}
        onClose={closeDialog}
        currentId={draft.savedId}
        documentNames={documentNames}
        onOpen={handleOpen}
        onDeleted={(id) => setDraft((current) => markDeleted(current, id))}
        onSignedOut={() => signInAgain("Your session has ended. Sign in again to see your documents.")}
      />
    </>
  );
}
