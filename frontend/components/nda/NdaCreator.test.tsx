import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { loadNdaTemplates, loadPdfFontCoverage } from "@/lib/nda/load";
import { NdaCreator } from "./NdaCreator";

describe("NdaCreator", () => {
  const html = renderToStaticMarkup(
    <NdaCreator templates={loadNdaTemplates()} fontCoverage={loadPdfFontCoverage()} />,
  );

  it("collects the agreement's details through the assistant chat, not a form", () => {
    expect(html).toContain("what is the NDA for, and who are the two parties?");
    expect(html).toContain('aria-label="Chat with the assistant"');
    expect(html).not.toContain("<fieldset");
    expect(html).not.toContain('type="date"');
  });

  it("still shows the agreement preview and the PDF download", () => {
    expect(html).toContain("Mutual Non-Disclosure Agreement");
    expect(html).toMatch(/<button[^>]*>Download PDF<\/button>/);
  });
});
