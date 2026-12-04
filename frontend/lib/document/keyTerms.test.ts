import { describe, expect, it } from "vitest";
import { countBlanks } from "./fill";
import { buildKeyTermsDocument, type TermsFields } from "./keyTerms";
import { loadLibrary } from "./load";
import type { Paragraph, PartyDetails } from "./types";

const library = loadLibrary();
const pilot = library.others.pilot;

const party = (company: string, name = ""): PartyDetails => ({ name, title: "", company, noticeAddress: "" });

function build(fields: Partial<TermsFields> = {}) {
  return buildKeyTermsDocument(
    pilot,
    { values: {}, parties: [party(""), party("")], ...fields },
    "2026-12-04",
    library.attribution,
  );
}

function text(paragraph: Paragraph): string {
  return paragraph.map((run) => (run.kind === "field" ? run.text || `[${run.placeholder}]` : run.text)).join("");
}

function section(heading: string, fields: Partial<TermsFields> = {}) {
  const found = build(fields).sections.find((s) => s.heading === heading);
  if (!found) throw new Error(`No ${heading} section`);
  return { hint: found.hint, text: found.paragraphs.map(text).join("\n") };
}

describe("buildKeyTermsDocument", () => {
  it("lists the parties, then each Key Term in documents.json order", () => {
    expect(build().sections.map((s) => s.heading)).toEqual([
      "Customer",
      "Provider",
      "Effective Date",
      "Pilot Period",
      "General Cap Amount",
      "Governing Law",
      "Chosen Courts",
    ]);
  });

  it("fills in the values and party companies, trimmed", () => {
    const fields = { values: { pilotPeriod: " 90 days " }, parties: [party("Acme Inc."), party("")] as [PartyDetails, PartyDetails] };
    expect(section("Pilot Period", fields).text).toBe("90 days");
    expect(section("Customer", fields).text).toBe("Acme Inc.");
    expect(section("Provider", fields).text).toBe("[Provider company name]");
  });

  it("shows today for a blank effective date, and formats a chosen one", () => {
    expect(section("Effective Date").text).toBe("December 4, 2026");
    expect(section("Effective Date", { values: { effectiveDate: "2027-01-15" } }).text).toBe("January 15, 2027");
  });

  it("describes each term and marks optional ones", () => {
    expect(section("Pilot Period").hint).toMatch(/^How long the Customer may evaluate/);
    const psa = buildKeyTermsDocument(library.others.psa, { values: {}, parties: [party(""), party("")] }, "2026-12-04", library.attribution);
    const dpa = psa.sections.find((s) => s.heading === "DPA");
    expect(dpa?.hint).toMatch(/ Optional\.$/);
    expect(text(dpa!.paragraphs[0])).toBe("[Fill in, or None]");
  });

  it("counts every blank, the effective date excepted", () => {
    expect(countBlanks(build())).toBe(6);
  });

  it("names the signature columns after the roles and fills the party rows", () => {
    const doc = build({ parties: [party("Acme Inc.", "Ada Lovelace"), party("Beta LLC")] });
    expect(doc.partyColumns).toEqual(["CUSTOMER", "PROVIDER"]);
    expect(doc.partyRows.map((row) => row.label)).toEqual(["Signature", "Print Name", "Title", "Company", "Notice Address", "Date"]);
    expect(doc.partyRows[1].values).toEqual(["Ada Lovelace", ""]);
    expect(doc.partyRows[3].values).toEqual(["Acme Inc.", "Beta LLC"]);
  });

  it("includes the Standard Terms with a Common Paper attribution", () => {
    const doc = build();
    expect(doc.title).toBe("Pilot Agreement");
    expect(doc.termsTitle).toBe("Pilot Agreement Standard Terms");
    expect(doc.clauses).toBe(pilot.standardTerms.clauses);
    expect(text(doc.coverFooter)).toBe("Common Paper Pilot Agreement free to use under CC BY 4.0.");
    expect(doc.termsFooter).toEqual(doc.coverFooter);
    expect(doc.coverFooter[1]).toEqual({ kind: "link", text: "CC BY 4.0", href: "https://creativecommons.org/licenses/by/4.0/" });
  });
});
