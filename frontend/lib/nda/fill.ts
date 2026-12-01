import type {
  CoverSectionTemplate,
  NdaDocument,
  NdaFormData,
  NdaSection,
  NdaTemplates,
  Paragraph,
  PartyDetails,
  PartyRow,
} from "./types";

/** Which party detail fills each row of the signature table. Other rows stay blank for signing. */
const PARTY_ROW_FIELDS: Record<string, keyof PartyDetails> = {
  "Print Name": "name",
  Title: "title",
  Company: "company",
  "Notice Address": "noticeAddress",
};

const EMPTY_PARTY: PartyDetails = { name: "", title: "", company: "", noticeAddress: "" };

/** Form defaults. The suggested Purpose comes from the template's own placeholder. */
export function defaultFormData(templates: NdaTemplates): NdaFormData {
  const purpose = findSection(templates.coverPage.sections, "Purpose")
    .body.flat()
    .find((run) => run.kind === "field");
  return {
    purpose: purpose?.kind === "field" ? purpose.placeholder : "",
    effectiveDate: "",
    mndaTerm: "expires",
    mndaTermYears: 1,
    confidentialityTerm: "years",
    confidentialityYears: 1,
    governingLaw: "",
    jurisdiction: "",
    modifications: "",
    parties: [{ ...EMPTY_PARTY }, { ...EMPTY_PARTY }],
  };
}

/** Formats an ISO date (yyyy-mm-dd) as e.g. "November 30, 2026". Returns "" if invalid. */
export function formatDate(iso: string): string {
  const match = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return "";
  const [year, month, day] = [+match[1], +match[2], +match[3]];
  const date = new Date(Date.UTC(year, month - 1, day));
  // Date.UTC rolls impossible dates over (Feb 31 becomes Mar 3), so reject any that changed.
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return "";
  }
  return date.toLocaleDateString("en-US", { dateStyle: "long", timeZone: "UTC" });
}

/** Longest term, in years, the form accepts. */
export const MAX_YEARS = 99;

/** "1 year", "3 years", or "" unless the value is a whole number from 1 to MAX_YEARS. */
export function formatYears(years: number): string {
  if (!Number.isInteger(years) || years < 1 || years > MAX_YEARS) return "";
  return years === 1 ? "1 year" : `${years} years`;
}

function findSection(sections: CoverSectionTemplate[], heading: string): CoverSectionTemplate {
  const section = sections.find((s) => s.heading === heading);
  if (!section) {
    throw new Error(`Mutual NDA Cover Page template has no "${heading}" section.`);
  }
  return section;
}

function pickOption(section: CoverSectionTemplate, index: number): Paragraph {
  const option = section.options[index];
  if (!option) {
    throw new Error(`"${section.heading}" in the Cover Page template has no option ${index + 1}.`);
  }
  return option;
}

/** Fills the paragraphs' blanks, in order, with `values`. User values are kept as plain text. */
function fillBlanks(paragraphs: Paragraph[], values: string[], heading: string): Paragraph[] {
  let next = 0;
  const filled = paragraphs.map((paragraph) =>
    paragraph.map((run) =>
      run.kind === "field" ? { ...run, text: (values[next++] ?? "").trim() } : run,
    ),
  );
  if (next !== values.length) {
    throw new Error(
      `"${heading}" in the Cover Page template has ${next} blanks; expected ${values.length}.`,
    );
  }
  return filled;
}

function plainParagraphs(text: string): Paragraph[] {
  return text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => [{ kind: "text", text: p }]);
}

function fillSection(section: CoverSectionTemplate, data: NdaFormData): NdaSection {
  const filled = (paragraphs: Paragraph[], values: string[]): NdaSection => ({
    heading: section.heading,
    hint: section.hint,
    paragraphs: fillBlanks(paragraphs, values, section.heading),
  });

  switch (section.heading) {
    case "Purpose":
      return filled(section.body, [data.purpose]);
    case "Effective Date":
      return filled(section.body, [formatDate(data.effectiveDate)]);
    case "MNDA Term":
      return data.mndaTerm === "expires"
        ? filled([pickOption(section, 0)], [formatYears(data.mndaTermYears)])
        : filled([pickOption(section, 1)], []);
    case "Term of Confidentiality":
      return data.confidentialityTerm === "years"
        ? filled([pickOption(section, 0)], [formatYears(data.confidentialityYears)])
        : filled([pickOption(section, 1)], []);
    case "Governing Law & Jurisdiction":
      return filled(section.body, [data.governingLaw, data.jurisdiction]);
    case "MNDA Modifications": {
      // The template body is an instruction ("List any modifications..."), so it is replaced.
      const paragraphs = plainParagraphs(data.modifications);
      return {
        heading: section.heading,
        hint: section.hint,
        paragraphs: paragraphs.length ? paragraphs : [[{ kind: "text", text: "None." }]],
      };
    }
    default:
      throw new Error(`Unexpected "${section.heading}" section in the Cover Page template.`);
  }
}

/** Number of Cover Page blanks the user has not filled in yet. */
export function countBlanks(doc: NdaDocument): number {
  return doc.sections
    .flatMap((section) => section.paragraphs.flat())
    .filter((run) => run.kind === "field" && !run.text).length;
}

/** e.g. "Mutual-NDA-Acme-Inc-Globex-LLC.pdf", or "Mutual-NDA.pdf" before companies are entered. */
export function pdfFileName(data: NdaFormData): string {
  const slug = (value: string) => value.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return [ "Mutual-NDA", ...data.parties.map((party) => slug(party.company)) ]
    .filter(Boolean)
    .join("-") + ".pdf";
}

/** Combines the templates with the user's answers into the completed agreement. */
export function buildNdaDocument(templates: NdaTemplates, data: NdaFormData): NdaDocument {
  const { coverPage, standardTerms } = templates;

  const partyRows: PartyRow[] = coverPage.partyRows.map((label) => {
    const field = PARTY_ROW_FIELDS[label];
    return {
      label,
      values: field
        ? [data.parties[0][field].trim(), data.parties[1][field].trim()]
        : ["", ""],
    };
  });

  return {
    title: coverPage.title,
    intro: coverPage.intro,
    sections: coverPage.sections.map((section) => fillSection(section, data)),
    signingStatement: coverPage.signingStatement,
    partyColumns: coverPage.partyColumns,
    partyRows,
    coverFooter: coverPage.footer,
    termsTitle: standardTerms.title,
    clauses: standardTerms.clauses,
    termsFooter: standardTerms.footer,
  };
}
