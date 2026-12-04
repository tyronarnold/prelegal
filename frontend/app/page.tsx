import type { Metadata } from "next";
import { Workspace } from "@/components/workspace/Workspace";
import { loadLibrary, loadPdfFontCoverage } from "@/lib/document/load";

export const metadata: Metadata = {
  title: "Legal Document Creator",
  description:
    "Draft a Common Paper legal agreement, such as an NDA or a Cloud Service Agreement, by " +
    "chatting with an AI assistant, save it to your account, and download it as a PDF.",
};

// Read once when the page is prerendered; the templates and font do not change per request.
const library = loadLibrary();
const fontCoverage = loadPdfFontCoverage();

export default function Home() {
  return <Workspace library={library} fontCoverage={fontCoverage} />;
}
