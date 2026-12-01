import { describe, expect, it } from "vitest";
import { loadNdaTemplates } from "./load";
import { parseCoverPage, parseInline, parseStandardTerms } from "./parse";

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

/** A minimal Cover Page in the same shape as the Common Paper template. */
const COVER_PAGE = [
  "# Test Agreement",
  "Intro text.",
  "## USING THIS AGREEMENT",
  "### Purpose",
  "<label>How it may be used</label>",
  "[Evaluating a deal.]",
  "### MNDA Term",
  "- [x] Expires [1 year(s)] from Effective Date.",
  "- [ ] Continues until terminated.",
  "By signing this Cover Page, each party agrees.",
  "|| PARTY 1 | PARTY 2 |",
  "|:--- | :---: | :---: |",
  "| Signature | | |",
  "| Notice Address <label>Email or postal address</label> | | |",
  "Footer text.",
];

describe("parseCoverPage with inline fixtures", () => {
  it("parses each part of a minimal Cover Page", () => {
    const page = parseCoverPage(COVER_PAGE.join("\n"));
    expect(page.title).toBe("Test Agreement");
    expect(page.intro).toEqual([{ kind: "text", text: "Intro text." }]);
    expect(page.sections).toEqual([
      {
        heading: "Purpose",
        hint: "How it may be used",
        body: [[{ kind: "field", text: "", placeholder: "Evaluating a deal." }]],
        options: [],
      },
      {
        heading: "MNDA Term",
        body: [],
        options: [
          [
            { kind: "text", text: "Expires " },
            { kind: "field", text: "", placeholder: "1 year(s)" },
            { kind: "text", text: " from Effective Date." },
          ],
          [{ kind: "text", text: "Continues until terminated." }],
        ],
      },
    ]);
    expect(page.partyColumns).toEqual(["PARTY 1", "PARTY 2"]);
    expect(page.partyRows).toEqual(["Signature", "Notice Address"]);
    expect(page.footer).toEqual([{ kind: "text", text: "Footer text." }]);
  });

  it("handles Windows line endings", () => {
    expect(parseCoverPage(COVER_PAGE.join("\r\n"))).toEqual(parseCoverPage(COVER_PAGE.join("\n")));
  });

  it("throws a clear error when a required part is missing", () => {
    const without = (prefix: string) => COVER_PAGE.filter((line) => !line.startsWith(prefix)).join("\n");
    expect(() => parseCoverPage(without("# "))).toThrow("missing its title");
    expect(() => parseCoverPage(without("By signing"))).toThrow("missing its signing statement");
    expect(() => parseCoverPage(without("|"))).toThrow("missing its signature table");
  });
});

describe("parseStandardTerms with inline fixtures", () => {
  it("parses numbered clauses and the footer", () => {
    const terms = parseStandardTerms("# Terms\n\n1. **One.** First.\n2. Second.\n\nFooter.");
    expect(terms.title).toBe("Terms");
    expect(terms.clauses).toHaveLength(2);
    expect(terms.clauses[1]).toEqual([{ kind: "text", text: "Second." }]);
    expect(terms.footer).toEqual([{ kind: "text", text: "Footer." }]);
  });

  it("throws when there are no clauses", () => {
    expect(() => parseStandardTerms("# Terms\n\nFooter.")).toThrow("has no clauses");
  });
});
