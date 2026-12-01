/** A run of inline content inside a paragraph of the agreement. */
export type Inline =
  | { kind: "text"; text: string }
  | { kind: "bold"; text: string }
  | { kind: "link"; text: string; href: string }
  /** A reference in the Standard Terms to a term defined on the Cover Page, e.g. "Purpose". */
  | { kind: "term"; text: string }
  /**
   * A blank the user fills in. `placeholder` is the template's bracketed hint;
   * `text` is the user's value, or "" while it is still blank.
   */
  | { kind: "field"; text: string; placeholder: string };

export type Paragraph = Inline[];

/** A `### Heading` section of the Cover Page template. */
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

export interface StandardTermsTemplate {
  title: string;
  /** Numbered clauses, in order. */
  clauses: Paragraph[];
  footer: Paragraph;
}

export interface NdaTemplates {
  coverPage: CoverPageTemplate;
  standardTerms: StandardTermsTemplate;
}

export interface PartyDetails {
  name: string;
  title: string;
  company: string;
  noticeAddress: string;
}

/** Everything the user enters in the form. */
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

export interface NdaSection {
  heading: string;
  hint?: string;
  paragraphs: Paragraph[];
}

export interface PartyRow {
  label: string;
  /** One value per party; "" for lines left blank for signing. */
  values: [string, string];
}

/** The completed agreement, ready to render as HTML or PDF. */
export interface NdaDocument {
  title: string;
  intro: Paragraph;
  sections: NdaSection[];
  signingStatement: Paragraph;
  partyColumns: [string, string];
  partyRows: PartyRow[];
  coverFooter: Paragraph;
  termsTitle: string;
  clauses: Paragraph[];
  termsFooter: Paragraph;
}
