"use client";

import { useState, useSyncExternalStore } from "react";
import { ChatPanel } from "@/components/chat/ChatPanel";
import { sendChat, type ChatMessage } from "@/lib/chat/api";
import { countBlanks } from "@/lib/document/fill";
import type { CatalogDocument, DocumentLibrary } from "@/lib/document/library";
import { unsupportedCharacters, type CodePointRanges } from "@/lib/document/pdfFont";
import { buildDocument, documentFileName, initialState, userText, type ChatState } from "@/lib/document/state";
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
      className="space-y-4 bg-white px-6 py-8 shadow-sm ring-1 ring-zinc-200 sm:px-10"
    >
      <div className="space-y-1">
        <h2 id="documents-heading" className="text-xl font-bold text-brand-navy">
          Documents I can draft
        </h2>
        <p className="text-sm text-zinc-600">
          Tell the assistant what you need. Your document appears here once you have chosen one.
        </p>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2">
        {documents.map((entry) => (
          <li key={entry.id} className="rounded-md border border-zinc-200 p-3">
            <p className="font-semibold text-zinc-900">{entry.name}</p>
            <p className="mt-1 text-sm text-zinc-600">{entry.description}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function DocumentCreator({
  library,
  fontCoverage,
}: {
  library: DocumentLibrary;
  /** The characters the PDF font can show. */
  fontCoverage: CodePointRanges;
}) {
  const [state, setState] = useState<ChatState>(() => initialState(library));
  const [status, setStatus] = useState<"idle" | "working" | "error">("idle");
  const today = useToday();

  const doc = buildDocument(library, state, today);
  const unsupported = unsupportedCharacters(userText(state), fontCoverage);

  // The assistant sees the state as entered (a blank effective date means today) and returns it
  // with its changes applied. Sending is disabled while waiting, so `state` cannot change meanwhile.
  async function handleChat(messages: ChatMessage[]): Promise<string> {
    const turn = await sendChat({ messages, state, today: todayIso() });
    setState(turn.state);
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
    <div className="grid gap-8 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
      <div className="lg:sticky lg:top-6 lg:self-start">
        <ChatPanel greeting={GREETING} onSend={handleChat} />
      </div>

      <div className="space-y-4 lg:sticky lg:top-6 lg:max-h-[calc(100vh-3rem)] lg:overflow-y-auto">
        {doc === null ? (
          <DocumentList documents={library.catalog} />
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-zinc-600" aria-live="polite">
                {blanks === 0
                  ? "All agreement terms are filled in."
                  : `${blanks} agreement term${blanks === 1 ? "" : "s"} still blank (highlighted below).`}
              </p>
              <button
                type="button"
                onClick={handleDownload}
                disabled={status === "working"}
                className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-zinc-700 disabled:cursor-wait disabled:opacity-60"
              >
                {status === "working" ? "Preparing PDF…" : "Download PDF"}
              </button>
            </div>
            <div aria-live="polite">
              {unsupported.length > 0 && (
                <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">
                  The PDF can&apos;t show these characters, so they will be missing from the download:{" "}
                  <span className="font-medium">{unsupported.join(" ")}</span>
                </p>
              )}
            </div>
            {status === "error" && (
              <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-800">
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
