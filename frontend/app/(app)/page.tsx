import type { Metadata } from "next";
import { NdaCreator } from "@/components/nda/NdaCreator";
import { loadNdaTemplates, loadPdfFontCoverage } from "@/lib/nda/load";

export const metadata: Metadata = {
  title: "Mutual NDA Creator",
  description: "Create a Common Paper Mutual Non-Disclosure Agreement and download it as a PDF.",
};

// Read once when the page is prerendered; the templates and font do not change per request.
const templates = loadNdaTemplates();
const fontCoverage = loadPdfFontCoverage();

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">
      <header className="mb-8 space-y-1">
        <h1 className="text-3xl font-bold text-zinc-900">Mutual NDA Creator</h1>
        <p className="max-w-2xl text-zinc-600">
          Tell the assistant about your agreement and it will fill in the terms and both
          parties&apos; details. The agreement updates as you chat, and you can download the
          completed document as a PDF.
        </p>
      </header>
      <NdaCreator templates={templates} fontCoverage={fontCoverage} />
    </main>
  );
}
