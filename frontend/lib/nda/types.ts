import type { Paragraph, PartyDetails, StandardTermsTemplate } from "@/lib/document/types";

/** A `### Heading` section of the Mutual NDA Cover Page template. */
export interface CoverSectionTemplate {
  heading: string;
  /** Guidance shown under the heading, from the template's `<label>`. */
  hint?: string;
  body: Paragraph[];
  /** Checkbox choices, in template order. Empty when the section has none. */
  options: Paragraph[];
}

export interface CoverPageTemplate {
  title: string;
  intro: Paragraph;
  sections: CoverSectionTemplate[];
  signingStatement: Paragraph;
  partyColumns: [string, string];
  /** Row labels of the signature table, e.g. "Print Name". */
  partyRows: string[];
  footer: Paragraph;
}

export interface NdaTemplates {
  coverPage: CoverPageTemplate;
  standardTerms: StandardTermsTemplate;
}

/** The Mutual NDA's fields (NdaFields in backend/app/documents/nda.py). */
export interface NdaFormData {
  purpose: string;
  /** ISO date (yyyy-mm-dd), or "" if not chosen. */
  effectiveDate: string;
  mndaTerm: "expires" | "untilTerminated";
  mndaTermYears: number;
  confidentialityTerm: "years" | "perpetual";
  confidentialityYears: number;
  governingLaw: string;
  jurisdiction: string;
  modifications: string;
  parties: [PartyDetails, PartyDetails];
}
