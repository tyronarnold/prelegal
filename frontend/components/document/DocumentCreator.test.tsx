import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { loadLibrary, loadPdfFontCoverage } from "@/lib/document/load";
import { DocumentCreator } from "./DocumentCreator";

describe("DocumentCreator", () => {
  const html = renderToStaticMarkup(
    <DocumentCreator library={loadLibrary()} fontCoverage={loadPdfFontCoverage()} />,
  );

  it("starts by asking which document the user needs, in the chat", () => {
    expect(html).toContain("Which legal document do you need?");
    expect(html).toContain('aria-label="Chat with the assistant"');
    expect(html).not.toContain("<fieldset");
  });

  it("lists the available documents until one is chosen", () => {
    expect(html).toContain("Documents I can draft");
    expect(html).toContain("Mutual Non-Disclosure Agreement");
    expect(html).toContain("Cloud Service Agreement");
    expect(html).toContain("AI Addendum");
    expect(html).not.toContain("Mutual Non-Disclosure Agreement Cover Page");
    expect(html).not.toContain("Download PDF");
  });
});
