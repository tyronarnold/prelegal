import type { Metadata } from "next";
import { DocumentCreator } from "@/components/document/DocumentCreator";
import { loadLibrary, loadPdfFontCoverage } from "@/lib/document/load";

export const metadata: Metadata = {
  title: "Legal Document Creator",
  description:
    "Draft a Common Paper legal agreement, such as an NDA or a Cloud Service Agreement, by " +
    "chatting with an AI assistant, and download it as a PDF.",
};

// Read once when the page is prerendered; the templates and font do not change per request.
const library = loadLibrary();
const fontCoverage = loadPdfFontCoverage();

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">
      <header className="mb-8 space-y-1">
        <h1 className="text-3xl font-bold text-zinc-900">Legal Document Creator</h1>
        <p className="max-w-2xl text-zinc-600">
          Tell the assistant what you need and it will pick the right agreement, then fill in the
          terms and both parties&apos; details. The agreement updates as you chat, and you can
          download the completed document as a PDF.
        </p>
      </header>
      <DocumentCreator library={library} fontCoverage={fontCoverage} />
    </main>
  );
}
