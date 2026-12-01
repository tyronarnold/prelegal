import { describe, expect, it } from "vitest";
import { loadNdaTemplates } from "./load";
import { parseInline } from "./parse";

describe("parseInline", () => {
  it("splits bold, term references, links, placeholders and plain text", () => {
    expect(
      parseInline(
        'See **MNDA** for the <span class="coverpage_link">Purpose</span>, [v1](https://x.test) and [1 year(s)].',
      ),
    ).toEqual([
      { kind: "text", text: "See " },
      { kind: "bold", text: "MNDA" },
      { kind: "text", text: " for the " },
      { kind: "term", text: "Purpose" },
      { kind: "text", text: ", " },
      { kind: "link", text: "v1", href: "https://x.test" },
      { kind: "text", text: " and " },
      { kind: "field", text: "", placeholder: "1 year(s)" },
      { kind: "text", text: "." },
    ]);
  });

  it("returns plain text unchanged", () => {
    expect(parseInline("No markup here.")).toEqual([{ kind: "text", text: "No markup here." }]);
  });
});

describe("Mutual NDA templates in templates/", () => {
  const { coverPage, standardTerms } = loadNdaTemplates();

  it("parses the Cover Page sections, options and hints", () => {
    expect(coverPage.title).toBe("Mutual Non-Disclosure Agreement");
    expect(coverPage.sections.map((s) => s.heading)).toEqual([
      "Purpose",
      "Effective Date",
      "MNDA Term",
      "Term of Confidentiality",
      "Governing Law & Jurisdiction",
      "MNDA Modifications",
    ]);
    const [purpose, , mndaTerm, confidentiality] = coverPage.sections;
    expect(purpose.hint).toBe("How Confidential Information may be used");
    expect(mndaTerm.options).toHaveLength(2);
    expect(confidentiality.options).toHaveLength(2);
  });

  it("parses the signature table and the text around it", () => {
    expect(coverPage.partyColumns).toEqual(["PARTY 1", "PARTY 2"]);
    expect(coverPage.partyRows).toEqual([
      "Signature",
      "Print Name",
      "Title",
      "Company",
      "Notice Address",
      "Date",
    ]);
    expect(coverPage.signingStatement[0]).toMatchObject({ text: expect.stringMatching(/^By signing/) });
    expect(coverPage.footer.some((run) => run.kind === "link")).toBe(true);
  });

  it("parses all 11 Standard Terms clauses", () => {
    expect(standardTerms.title).toBe("Standard Terms");
    expect(standardTerms.clauses).toHaveLength(11);
    expect(standardTerms.clauses[0][0]).toEqual({ kind: "bold", text: "Introduction" });
    expect(standardTerms.clauses[8].filter((run) => run.kind === "term").map((run) => run.text)).toEqual([
      "Governing Law",
      "Governing Law",
      "Jurisdiction",
      "Jurisdiction",
    ]);
  });
});
