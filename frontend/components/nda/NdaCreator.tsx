"use client";

import { useState, useSyncExternalStore } from "react";
import { buildNdaDocument, countBlanks, defaultFormData, pdfFileName } from "@/lib/nda/fill";
import { unsupportedCharacters, type CodePointRanges } from "@/lib/nda/pdfFont";
import type { NdaDocument, NdaFormData, NdaTemplates, PartyDetails } from "@/lib/nda/types";
import { NdaForm } from "./NdaForm";
import { NdaPreview } from "./NdaPreview";

const noSubscribe = () => () => {};

function todayIso(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** Today's local date on the client; "" while prerendering, so the static HTML has no stale date. */
function useToday(): string {
  return useSyncExternalStore(noSubscribe, todayIso, () => "");
}

async function downloadPdf(doc: NdaDocument, fileName: string) {
  // Loaded on demand: the PDF renderer is large and only needed for downloads.
  const [{ pdf }, { NdaPdf, registerPdfFont }] = await Promise.all([
    import("@react-pdf/renderer"),
    import("./NdaPdf"),
  ]);
  registerPdfFont((file) => new URL(`/fonts/${file}`, window.location.href).href);
  const blob = await pdf(<NdaPdf doc={doc} />).toBlob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  // The browser reads the blob after click() returns; revoking too early cancels the download.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function NdaCreator({
  templates,
  fontCoverage,
}: {
  templates: NdaTemplates;
  /** The characters the PDF font can show. */
  fontCoverage: CodePointRanges;
}) {
  const [form, setForm] = useState(() => defaultFormData(templates));
  const [status, setStatus] = useState<"idle" | "working" | "error">("idle");
  const today = useToday();

  // The effective date defaults to today until the user picks one.
  const data: NdaFormData = { ...form, effectiveDate: form.effectiveDate || today };
  const doc = buildNdaDocument(templates, data);
  const blanks = countBlanks(doc);
  const unsupported = unsupportedCharacters(data, fontCoverage);

  const update = (patch: Partial<NdaFormData>) => setForm((prev) => ({ ...prev, ...patch }));
  const updateParty = (index: 0 | 1, patch: Partial<PartyDetails>) =>
    setForm((prev) => {
      const parties: NdaFormData["parties"] = [...prev.parties];
      parties[index] = { ...parties[index], ...patch };
      return { ...prev, parties };
    });

  async function handleDownload() {
    setStatus("working");
    try {
      await downloadPdf(doc, pdfFileName(data));
      setStatus("idle");
    } catch (error) {
      console.error("Failed to generate the Mutual NDA PDF", error);
      setStatus("error");
    }
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
      <NdaForm data={data} onChange={update} onPartyChange={updateParty} />

      <div className="space-y-4 lg:sticky lg:top-6 lg:max-h-[calc(100vh-3rem)] lg:overflow-y-auto">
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
        <NdaPreview doc={doc} />
      </div>
    </div>
  );
}
