import { emptyParties, formatDate, partyRow } from "@/lib/document/fill";
import type { DocumentSection, LegalDocument, Paragraph } from "@/lib/document/types";
import type { CoverSectionTemplate, NdaFormData, NdaTemplates } from "./types";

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
    parties: emptyParties(),
  };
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

function fillSection(section: CoverSectionTemplate, data: NdaFormData): DocumentSection {
  const filled = (paragraphs: Paragraph[], values: string[]): DocumentSection => ({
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

/** Combines the templates with the user's answers into the completed agreement. */
export function buildNdaDocument(templates: NdaTemplates, data: NdaFormData): LegalDocument {
  const { coverPage, standardTerms } = templates;
  return {
    title: coverPage.title,
    intro: coverPage.intro,
    sections: coverPage.sections.map((section) => fillSection(section, data)),
    signingStatement: coverPage.signingStatement,
    partyColumns: coverPage.partyColumns,
    partyRows: coverPage.partyRows.map((label) => partyRow(label, data.parties)),
    coverFooter: coverPage.footer,
    termsTitle: standardTerms.title,
    clauses: standardTerms.clauses,
    termsFooter: standardTerms.footer,
  };
}
