"use client";

import { useState, useSyncExternalStore, type ReactNode } from "react";
import { ChatPanel } from "@/components/chat/ChatPanel";
import { AlertIcon, DocumentIcon, DownloadIcon } from "@/components/ui/icons";
import { errorBox, primaryButton } from "@/components/ui/styles";
import { sendChat, type ChatMessage } from "@/lib/chat/api";
import { DRAFT_DISCLAIMER } from "@/lib/document/disclaimer";
import { countBlanks } from "@/lib/document/fill";
import type { CatalogDocument, DocumentLibrary } from "@/lib/document/library";
import { unsupportedCharacters, type CodePointRanges } from "@/lib/document/pdfFont";
import { buildDocument, documentFileName, userText, type ChatState } from "@/lib/document/state";
import type { LegalDocument } from "@/lib/document/types";
import { DocumentPreview } from "./DocumentPreview";

const noSubscribe = () => () => {};

/**
 * The assistant's opening message. The backend's instructions assume it asked this
 * (GREETING_TOPIC in backend/app/documents/prompt.py).
 */
const GREETING =
  "Hi! I'll help you draft a legal agreement.\n\nWhich legal document do you need? Tell me a " +
  "little about what it's for, and I'll suggest the right one.";

function todayIso(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** Today's local date on the client; "" while prerendering, so the static HTML has no stale date. */
function useToday(): string {
  return useSyncExternalStore(noSubscribe, todayIso, () => "");
}

async function downloadPdf(doc: LegalDocument, fileName: string) {
  // Loaded on demand: the PDF renderer is large and only needed for downloads.
  const [{ pdf }, { DocumentPdf, registerPdfFont }] = await Promise.all([
    import("@react-pdf/renderer"),
    import("./DocumentPdf"),
  ]);
  registerPdfFont((file) => new URL(`/fonts/${file}`, window.location.href).href);
  const blob = await pdf(<DocumentPdf doc={doc} />).toBlob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  // The browser reads the blob after click() returns; revoking too early cancels the download.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Shown in place of the preview until the user has chosen a document. */
function DocumentList({ documents }: { documents: CatalogDocument[] }) {
  return (
    <section
      aria-labelledby="documents-heading"
      className="space-y-5 rounded-2xl bg-white px-6 py-7 shadow-sm ring-1 ring-zinc-200 sm:px-8"
    >
      <div className="space-y-1">
        <h2 id="documents-heading" className="text-lg font-semibold text-brand-navy">
          Documents I can draft
        </h2>
        <p className="text-sm text-zinc-500">
          Tell the assistant what you need. Your document appears here once you have chosen one.
        </p>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2">
        {documents.map((entry) => (
          <li
            key={entry.id}
            className="flex gap-3 rounded-xl border border-zinc-200 p-4 transition-colors hover:border-brand-blue/40 hover:bg-brand-blue/[0.03]"
          >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand-navy/5 text-brand-navy">
              <DocumentIcon className="size-5" />
            </span>
            <div>
              <p className="font-semibold text-zinc-900">{entry.name}</p>
              <p className="mt-1 text-sm leading-relaxed text-zinc-500">{entry.description}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The reminder that every document is a draft that needs a lawyer's review. */
export function DraftNotice() {
  return (
    <p
      role="note"
      className="flex gap-2.5 rounded-xl bg-brand-yellow/10 px-4 py-3 text-sm text-amber-900 ring-1 ring-brand-yellow/40 ring-inset"
    >
      <AlertIcon className="mt-0.5 size-4 shrink-0 text-brand-yellow" />
      <span>
        <strong className="font-semibold">Draft for legal review.</strong> {DRAFT_DISCLAIMER}
      </span>
    </p>
  );
}

/**
 * The chat with the assistant beside the document it is drafting. The parent holds the document
 * (`state`) and conversation, so it can save, reopen or reset them; it gets each completed turn
 * through `onTurn`. To load a different conversation, change `chatKey`.
 */
export function DocumentCreator({
  library,
  fontCoverage,
  state,
  initialMessages,
  chatKey,
  onTurn,
  actions,
}: {
  library: DocumentLibrary;
  /** The characters the PDF font can show. */
  fontCoverage: CodePointRanges;
  state: ChatState;
  /** The conversation so far when the chat is (re)loaded. */
  initialMessages: ChatMessage[];
  chatKey: string | number;
  /** A turn of the chat completed: the whole conversation now, and the updated state. */
  onTurn: (messages: ChatMessage[], state: ChatState) => void;
  /** More buttons for the document's toolbar, such as Save. */
  actions?: ReactNode;
}) {
  const [status, setStatus] = useState<"idle" | "working" | "error">("idle");
  const today = useToday();

  const doc = buildDocument(library, state, today);
  const unsupported = unsupportedCharacters(userText(state), fontCoverage);

  // The assistant sees the state as entered (a blank effective date means today) and returns it
  // with its changes applied. Sending is disabled while waiting, so `state` cannot change meanwhile.
  async function handleChat(messages: ChatMessage[]): Promise<string> {
    const turn = await sendChat({ messages, state, today: todayIso() });
    onTurn([...messages, { role: "assistant", content: turn.reply }], turn.state);
    return turn.reply;
  }

  async function handleDownload() {
    if (!doc) return;
    setStatus("working");
    try {
      await downloadPdf(doc, documentFileName(library, state));
      setStatus("idle");
    } catch (error) {
      console.error(`Failed to generate the ${doc.title} PDF`, error);
      setStatus("error");
    }
  }

  const blanks = doc ? countBlanks(doc) : 0;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:gap-8">
      <div className="lg:sticky lg:top-24 lg:self-start">
        <ChatPanel key={chatKey} greeting={GREETING} onSend={handleChat} initialMessages={initialMessages} />
      </div>

      <div className="space-y-4">
        {doc === null ? (
          <DocumentList documents={library.catalog} />
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white px-4 py-3 shadow-sm ring-1 ring-zinc-200">
              <p className="flex items-center gap-2 text-sm text-zinc-600" aria-live="polite">
                <span
                  aria-hidden="true"
                  className={`size-2 rounded-full ${blanks === 0 ? "bg-emerald-500" : "bg-brand-yellow"}`}
                />
                {blanks === 0
                  ? "All agreement terms are filled in."
                  : `${blanks} agreement term${blanks === 1 ? "" : "s"} still blank (highlighted below).`}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {actions}
                <button
                  type="button"
                  onClick={handleDownload}
                  disabled={status === "working"}
                  className={`${primaryButton} disabled:cursor-wait`}
                >
                  <DownloadIcon />
                  {status === "working" ? "Preparing PDF…" : "Download PDF"}
                </button>
              </div>
            </div>
            <DraftNotice />
            <div aria-live="polite">
              {unsupported.length > 0 && (
                <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200 ring-inset">
                  The PDF can&apos;t show these characters, so they will be missing from the download:{" "}
                  <span className="font-medium">{unsupported.join(" ")}</span>
                </p>
              )}
            </div>
            {status === "error" && (
              <p role="alert" className={errorBox}>
                The PDF could not be created. Please try again.
              </p>
            )}
            <DocumentPreview doc={doc} />
          </>
        )}
      </div>
    </div>
  );
}
