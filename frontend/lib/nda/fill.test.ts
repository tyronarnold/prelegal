import { describe, expect, it } from "vitest";
import {
  buildNdaDocument,
  countBlanks,
  defaultFormData,
  formatDate,
  formatYears,
  pdfFileName,
} from "./fill";
import { loadNdaTemplates } from "./load";
import type { NdaDocument, NdaFormData, Paragraph } from "./types";

const templates = loadNdaTemplates();

/** Flattens a paragraph to text, showing unfilled blanks as [placeholder]. */
function text(paragraph: Paragraph): string {
  return paragraph
    .map((run) => (run.kind === "field" ? run.text || `[${run.placeholder}]` : run.text))
    .join("");
}

function section(doc: NdaDocument, heading: string): string[] {
  const found = doc.sections.find((s) => s.heading === heading);
  if (!found) throw new Error(`No ${heading} section`);
  return found.paragraphs.map(text);
}

function completeForm(): NdaFormData {
  return {
    ...defaultFormData(templates),
    purpose: "Exploring a joint venture.",
    effectiveDate: "2026-11-30",
    mndaTermYears: 2,
    confidentialityYears: 3,
    governingLaw: "Delaware",
    jurisdiction: "courts located in New Castle, DE",
    modifications: "Clause 6 does not apply.\n\nNotices may be sent by email only.",
    parties: [
      { name: "Ada Lovelace", title: "CEO", company: "Acme Inc.", noticeAddress: "ada@acme.test" },
      { name: "Alan Turing", title: "CTO", company: "Globex LLC", noticeAddress: "1 Main St" },
    ],
  };
}

describe("formatDate", () => {
  it("formats ISO dates in long US form", () => {
    expect(formatDate("2026-11-30")).toBe("November 30, 2026");
    expect(formatDate("2027-01-01")).toBe("January 1, 2027");
  });

  it("returns an empty string for missing or invalid dates", () => {
    expect(formatDate("")).toBe("");
    expect(formatDate("30/11/2026")).toBe("");
  });

  it("rejects impossible dates instead of rolling them over", () => {
    expect(formatDate("2026-02-31")).toBe("");
    expect(formatDate("2026-13-01")).toBe("");
    expect(formatDate("2026-00-10")).toBe("");
    expect(formatDate("2028-02-29")).toBe("February 29, 2028");
  });
});

describe("formatYears", () => {
  it("pluralizes", () => {
    expect(formatYears(1)).toBe("1 year");
    expect(formatYears(5)).toBe("5 years");
  });

  it("rejects values that are not whole numbers from 1 to 99", () => {
    expect(formatYears(99)).toBe("99 years");
    expect(formatYears(100)).toBe("");
    expect(formatYears(0)).toBe("");
    expect(formatYears(1.5)).toBe("");
    expect(formatYears(Number.NaN)).toBe("");
  });
});

describe("pdfFileName", () => {
  it("names the file after both companies", () => {
    expect(pdfFileName(completeForm())).toBe("Mutual-NDA-Acme-Inc-Globex-LLC.pdf");
  });

  it("falls back to a generic name", () => {
    expect(pdfFileName(defaultFormData(templates))).toBe("Mutual-NDA.pdf");
  });
});

describe("defaultFormData", () => {
  it("suggests the template's Purpose and 1-year terms", () => {
    const data = defaultFormData(templates);
    expect(data.purpose).toBe("Evaluating whether to enter into a business relationship with the other party.");
    expect(data.mndaTermYears).toBe(1);
    expect(data.confidentialityYears).toBe(1);
  });
});

describe("buildNdaDocument", () => {
  it("fills every Cover Page section from the form", () => {
    const doc = buildNdaDocument(templates, completeForm());

    expect(section(doc, "Purpose")).toEqual(["Exploring a joint venture."]);
    expect(section(doc, "Effective Date")).toEqual(["November 30, 2026"]);
    expect(section(doc, "MNDA Term")).toEqual(["Expires 2 years from Effective Date."]);
    expect(section(doc, "Term of Confidentiality")[0]).toMatch(/^3 years from Effective Date, but in the case of trade secrets/);
    expect(section(doc, "Governing Law & Jurisdiction")).toEqual([
      "Governing Law: Delaware",
      "Jurisdiction: courts located in New Castle, DE",
    ]);
    expect(section(doc, "MNDA Modifications")).toEqual([
      "Clause 6 does not apply.",
      "Notices may be sent by email only.",
    ]);
  });

  it("uses the second option for open-ended terms", () => {
    const doc = buildNdaDocument(templates, {
      ...completeForm(),
      mndaTerm: "untilTerminated",
      confidentialityTerm: "perpetual",
    });
    expect(section(doc, "MNDA Term")).toEqual([
      "Continues until terminated in accordance with the terms of the MNDA.",
    ]);
    expect(section(doc, "Term of Confidentiality")).toEqual(["In perpetuity."]);
  });

  it("leaves blanks unfilled and says None when there are no modifications", () => {
    const doc = buildNdaDocument(templates, defaultFormData(templates));
    expect(section(doc, "Effective Date")).toEqual(["[Today’s date]"]);
    expect(section(doc, "Governing Law & Jurisdiction")[0]).toBe("Governing Law: [Fill in state]");
    expect(section(doc, "MNDA Modifications")).toEqual(["None."]);
  });

  it("fills party details and leaves signature and date lines blank", () => {
    const doc = buildNdaDocument(templates, completeForm());
    expect(doc.partyRows).toEqual([
      { label: "Signature", values: ["", ""] },
      { label: "Print Name", values: ["Ada Lovelace", "Alan Turing"] },
      { label: "Title", values: ["CEO", "CTO"] },
      { label: "Company", values: ["Acme Inc.", "Globex LLC"] },
      { label: "Notice Address", values: ["ada@acme.test", "1 Main St"] },
      { label: "Date", values: ["", ""] },
    ]);
  });

  it("keeps user input as plain text, never as markup", () => {
    const doc = buildNdaDocument(templates, {
      ...completeForm(),
      purpose: '**bold** <span class="coverpage_link">x</span> [y](javascript:alert(1))',
    });
    const purpose = doc.sections[0].paragraphs[0];
    expect(purpose).toHaveLength(1);
    expect(purpose[0]).toMatchObject({ kind: "field", text: expect.stringContaining("**bold**") });
  });

  it("counts the Cover Page blanks still to fill", () => {
    expect(countBlanks(buildNdaDocument(templates, defaultFormData(templates)))).toBe(3);
    expect(countBlanks(buildNdaDocument(templates, completeForm()))).toBe(0);
  });

  it("includes the Standard Terms unchanged", () => {
    const doc = buildNdaDocument(templates, completeForm());
    expect(doc.termsTitle).toBe("Standard Terms");
    expect(doc.clauses).toBe(templates.standardTerms.clauses);
  });
});

describe("blank handling", () => {
  it("treats whitespace-only answers as blank", () => {
    const doc = buildNdaDocument(templates, { ...completeForm(), purpose: "   ", governingLaw: "\n\t" });
    expect(countBlanks(doc)).toBe(2);
    expect(section(doc, "Purpose")[0]).toMatch(/^\[/);
  });

  it("leaves a term blank when the number of years is invalid", () => {
    for (const years of [Number.NaN, 0, 100, 2.5]) {
      const doc = buildNdaDocument(templates, { ...completeForm(), mndaTermYears: years });
      expect(countBlanks(doc)).toBe(1);
      expect(section(doc, "MNDA Term")).toEqual(["Expires [1 year(s)] from Effective Date."]);
    }
  });

  it("ignores the years when an open-ended term is chosen", () => {
    const doc = buildNdaDocument(templates, {
      ...completeForm(),
      mndaTerm: "untilTerminated",
      mndaTermYears: Number.NaN,
    });
    expect(countBlanks(doc)).toBe(0);
  });
});

describe("pdfFileName edge cases", () => {
  it("uses only the companies that are filled in", () => {
    const data = completeForm();
    data.parties[1].company = "";
    expect(pdfFileName(data)).toBe("Mutual-NDA-Acme-Inc.pdf");
  });

  it("drops characters that are unsafe in file names", () => {
    const data = completeForm();
    data.parties[0].company = "  A/B: C*?  ";
    data.parties[1].company = "!!!";
    expect(pdfFileName(data)).toBe("Mutual-NDA-A-B-C.pdf");
  });
});
