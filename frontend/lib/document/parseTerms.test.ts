import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseStandardTerms } from "./parseTerms";
import type { Clause } from "./types";

const TEMPLATES = path.join(process.cwd(), "..", "templates");

/** Every clause in the tree, depth first, with its depth. */
function flatten(clauses: Clause[], depth = 0): { clause: Clause; depth: number }[] {
  return clauses.flatMap((clause) => [{ clause, depth }, ...flatten(clause.children, depth + 1)]);
}

function plainText(clause: Clause): string {
  return (clause.title ?? "") + clause.text.map((run) => run.text).join("");
}

const NESTED = [
  "# Test Agreement",
  "",
  '1. <span class="header_2" id="1">Service</span>',
  '    1. <span class="header_3" id="1.1">Access and Use.</span>  Customer may use it.',
  '    2. <span class="header_3">Restrictions.</span>',
  "        a. Do not copy it.",
  "",
  "        b. Do not resell it:",
  "            i. to anyone;",
  "            ii. ever.",
  "2. Definitions",
  '    1. <span id="2.1"></span>**"Product"** means the product.',
  '    2. <span class="header_3">Payment Dispute</span>. Tell us.',
];

describe("parseStandardTerms with inline fixtures", () => {
  const terms = parseStandardTerms(NESTED.join("\n"), "Test");

  it("nests clauses by indentation and keeps the template's numbers", () => {
    expect(terms.title).toBe("Test Agreement");
    expect(flatten(terms.clauses).map(({ clause, depth }) => `${depth}:${clause.label}`)).toEqual([
      "0:1.",
      "1:1.1",
      "1:1.2",
      "2:(a)",
      "2:(b)",
      "3:(i)",
      "3:(ii)",
      "0:2.",
      "1:2.1",
      "1:2.2",
    ]);
  });

  it("separates section headings and clause titles from the clause text", () => {
    const [service, definitions] = terms.clauses;
    expect(service).toMatchObject({ title: "Service", text: [] });
    expect(service.children[0]).toMatchObject({
      title: "Access and Use.",
      text: [{ kind: "text", text: "Customer may use it." }],
    });
    expect(service.children[1]).toMatchObject({ title: "Restrictions.", text: [] });
    // A top-level item with sub-clauses but no heading markup is still a heading.
    expect(definitions).toMatchObject({ title: "Definitions", text: [] });
    // A title whose period comes after the span keeps the period.
    expect(definitions.children[1]).toMatchObject({ title: "Payment Dispute.", text: [{ text: "Tell us." }] });
  });

  it("keeps an unnumbered last line as the footer, and Windows line endings work", () => {
    const withFooter = parseStandardTerms("# T\r\n1. **One.** First.\r\n2. Second.\r\n\r\nFooter.", "T");
    expect(withFooter.clauses.map((clause) => clause.label)).toEqual(["1.", "2."]);
    expect(withFooter.clauses[1]).toEqual({ label: "2.", text: [{ kind: "text", text: "Second." }], children: [] });
    expect(withFooter.footer).toEqual([{ kind: "text", text: "Footer." }]);
    expect(terms.footer).toBeUndefined();
  });

  it("throws a clear error when the title or clauses are missing", () => {
    expect(() => parseStandardTerms("1. Clause.", "Test")).toThrow("Test Standard Terms template is missing its title");
    expect(() => parseStandardTerms("# T\n\nFooter.", "Test")).toThrow("has no clauses");
  });
});

describe("every Standard Terms template in templates/", () => {
  const files = [
    "AI-Addendum.md",
    "BAA.md",
    "CSA.md",
    "design-partner-agreement.md",
    "DPA.md",
    "Mutual-NDA.md",
    "Partnership-Agreement.md",
    "Pilot-Agreement.md",
    "psa.md",
    "sla.md",
    "Software-License-Agreement.md",
  ];

  it.each(files)("%s parses without leftover markup", (file) => {
    const terms = parseStandardTerms(readFileSync(path.join(TEMPLATES, file), "utf-8"), file);
    const all = flatten(terms.clauses);

    expect(all.length).toBeGreaterThan(5);
    for (const { clause } of all) {
      expect(plainText(clause)).not.toMatch(/<\/?span|\*\*|\]\(|‎/);
      expect(clause.label).toMatch(/^(\d+\.|\d+\.\d+|\([a-z]+\))$/);
    }
    if (file !== "Mutual-NDA.md") {
      // Every top-level clause is a section heading, such as "1. Service".
      expect(terms.clauses.every((clause) => clause.title)).toBe(true);
    }
  });

  it("finds four levels only in the DPA, and every cross-reference points at a real clause", () => {
    for (const file of files) {
      const markdown = readFileSync(path.join(TEMPLATES, file), "utf-8");
      const all = flatten(parseStandardTerms(markdown, file).clauses);
      expect(all.some(({ depth }) => depth === 3)).toBe(file === "DPA.md");

      const labels = new Set<string>();
      for (const { clause, depth } of all) {
        if (depth === 0) labels.add(clause.label.replace(/\.$/, ""));
        if (depth === 1) labels.add(clause.label);
      }
      // "Section 19 of the UK Addendum" and the like point at other documents.
      for (const [, reference] of markdown.matchAll(/Section (\d+(?:\.\d+)?)(?![\dA-Z]| of )/g)) {
        expect(labels, `${file}: Section ${reference}`).toContain(reference);
      }
    }
  });
});
