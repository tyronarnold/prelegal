import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { buildKeyTermsDocument } from "@/lib/document/keyTerms";
import { loadLibrary } from "@/lib/document/load";
import { buildNdaDocument, defaultFormData } from "@/lib/nda/fill";
import type { NdaFormData } from "@/lib/nda/types";
import { DocumentPreview } from "./DocumentPreview";

const library = loadLibrary();

function renderNda(patch: Partial<NdaFormData>) {
  const doc = buildNdaDocument(library.nda, { ...defaultFormData(library.nda), ...patch });
  return renderToStaticMarkup(<DocumentPreview doc={doc} />);
}

describe("DocumentPreview of the Mutual NDA", () => {
  it("shows the Cover Page, party table and all Standard Terms clauses", () => {
    const html = renderNda({ governingLaw: "Delaware" });
    expect(html).toContain("Mutual Non-Disclosure Agreement");
    expect(html).toContain("Delaware");
    expect(html).toContain("PARTY 1");
    expect(html.match(/<li/g)).toHaveLength(11);
  });

  it("shows unfilled blanks as their bracketed placeholder", () => {
    expect(renderNda({ governingLaw: "" })).toContain("[Fill in state]");
  });

  it("escapes user input instead of rendering it as HTML", () => {
    const html = renderNda({ purpose: '<img src=x onerror="alert(1)">' });
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;");
  });
});

describe("DocumentPreview of a document with Key Terms", () => {
  const dpa = buildKeyTermsDocument(
    library.others.dpa,
    { values: {}, parties: defaultFormData(library.nda).parties },
    "2026-12-04",
    library.attribution,
  );
  const html = renderToStaticMarkup(<DocumentPreview doc={dpa} />);

  it("shows section headings and nested clause numbers down to four levels", () => {
    expect(html).toMatch(/<h3[^>]*>1\. Processor and Subprocessor Relationships/);
    expect(html).toContain(">3.2<");
    expect(html).toContain(">(a)<");
    expect(html).toContain(">(i)<");
  });

  it("shows the Key Terms and the party roles", () => {
    expect(html).toContain("Approved Subprocessors");
    expect(html).toContain("CUSTOMER");
    expect(html).toContain("[Customer company name]");
  });
});
