import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { buildNdaDocument, defaultFormData } from "@/lib/nda/fill";
import { loadNdaTemplates } from "@/lib/nda/load";
import type { NdaFormData } from "@/lib/nda/types";
import { NdaPreview } from "./NdaPreview";

const templates = loadNdaTemplates();

function render(patch: Partial<NdaFormData>) {
  const doc = buildNdaDocument(templates, { ...defaultFormData(templates), ...patch });
  return renderToStaticMarkup(<NdaPreview doc={doc} />);
}

describe("NdaPreview", () => {
  it("shows the Cover Page, party table and all Standard Terms clauses", () => {
    const html = render({ governingLaw: "Delaware" });
    expect(html).toContain("Mutual Non-Disclosure Agreement");
    expect(html).toContain("Delaware");
    expect(html).toContain("PARTY 1");
    expect(html.match(/<li/g)).toHaveLength(11);
  });

  it("shows unfilled blanks as their bracketed placeholder", () => {
    expect(render({ governingLaw: "" })).toContain("[Fill in state]");
  });

  it("escapes user input instead of rendering it as HTML", () => {
    const html = render({ purpose: '<img src=x onerror="alert(1)">' });
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;");
  });
});
