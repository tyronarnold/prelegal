import { describe, expect, it } from "vitest";
import { countBlanks, formatDate, partyRow, pdfFileName } from "./fill";
import type { LegalDocument, PartyDetails } from "./types";

const party = (company: string): PartyDetails => ({ name: "", title: "", company, noticeAddress: "" });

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

describe("pdfFileName", () => {
  it("names the file after the document and both companies", () => {
    expect(pdfFileName("Cloud Service Agreement", [party("Acme Inc."), party("Globex LLC")])).toBe(
      "Cloud-Service-Agreement-Acme-Inc-Globex-LLC.pdf",
    );
  });

  it("uses only the companies that are filled in", () => {
    expect(pdfFileName("Mutual NDA", [party("Acme Inc."), party("")])).toBe("Mutual-NDA-Acme-Inc.pdf");
  });

  it("drops characters that are unsafe in file names", () => {
    expect(pdfFileName("Mutual NDA", [party("  A/B: C*?  "), party("!!!")])).toBe("Mutual-NDA-A-B-C.pdf");
  });
});

describe("partyRow", () => {
  const parties: [PartyDetails, PartyDetails] = [
    { name: " Ada ", title: "CEO", company: "Acme", noticeAddress: "ada@acme.test" },
    party("Globex"),
  ];

  it("fills the rows for party details, trimmed", () => {
    expect(partyRow("Print Name", parties)).toEqual({ label: "Print Name", values: ["Ada", ""] });
    expect(partyRow("Company", parties)).toEqual({ label: "Company", values: ["Acme", "Globex"] });
  });

  it("leaves signing rows blank", () => {
    expect(partyRow("Signature", parties).values).toEqual(["", ""]);
    expect(partyRow("Date", parties).values).toEqual(["", ""]);
  });
});

describe("countBlanks", () => {
  it("counts unfilled blanks in the Cover Page sections only", () => {
    const doc = {
      sections: [
        { heading: "A", paragraphs: [[{ kind: "field", text: "", placeholder: "x" }]] },
        { heading: "B", paragraphs: [[{ kind: "field", text: "done", placeholder: "y" }]] },
      ],
    } as unknown as LegalDocument;
    expect(countBlanks(doc)).toBe(1);
  });
});
