import { renderToBuffer } from "@react-pdf/renderer";
import { describe, expect, it } from "vitest";
import { buildNdaDocument, defaultFormData } from "@/lib/nda/fill";
import { loadNdaTemplates, pdfFontPath } from "@/lib/nda/load";
import { NdaPdf, registerPdfFont } from "./NdaPdf";

const templates = loadNdaTemplates();
registerPdfFont(pdfFontPath);

/** Number of pages in a PDF, counted from its page objects. */
function pageCount(pdf: Buffer): number {
  return pdf.toString("latin1").match(/\/Type \/Page\b/g)?.length ?? 0;
}

describe("NdaPdf", () => {
  it("renders the agreement to a multi-page PDF", async () => {
    const doc = buildNdaDocument(templates, defaultFormData(templates));
    const pdf = await renderToBuffer(<NdaPdf doc={doc} />);
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(pageCount(pdf)).toBeGreaterThanOrEqual(2);
  });

  it("flows long modifications onto extra pages", async () => {
    const base = defaultFormData(templates);
    const short = await renderToBuffer(<NdaPdf doc={buildNdaDocument(templates, base)} />);
    const modifications = Array.from({ length: 120 }, (_, i) => `Modification number ${i + 1} applies.`).join("\n\n");
    const long = await renderToBuffer(<NdaPdf doc={buildNdaDocument(templates, { ...base, modifications })} />);
    expect(pageCount(long)).toBeGreaterThan(pageCount(short));
  });

  it("embeds the Noto Serif font so text beyond Western European characters renders", async () => {
    const data = defaultFormData(templates);
    data.parties[0].company = "Łódź Sp. z o.o. – “Иванов” €";
    const pdf = (await renderToBuffer(<NdaPdf doc={buildNdaDocument(templates, data)} />)).toString("latin1");
    expect(pdf).toMatch(/\/BaseFont \/[A-Z]{6}\+NotoSerif-Regular/);
    expect(pdf).toMatch(/\/BaseFont \/[A-Z]{6}\+NotoSerif-Bold/);
    // react-pdf falls back to Helvetica only for characters the font lacks; there should be none.
    expect(pdf).not.toMatch(/\/BaseFont \/(Times|Helvetica)/);
  });
});
