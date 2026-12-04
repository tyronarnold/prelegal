/** A run of inline content inside a paragraph of an agreement. */
export type Inline =
  | { kind: "text"; text: string }
  | { kind: "bold"; text: string }
  | { kind: "link"; text: string; href: string }
  /**
   * A reference in the Standard Terms to a term defined on the Cover Page or Key Terms, e.g.
   * "Purpose" or "General Cap Amount". `bold` when it sits inside bold text.
   */
  | { kind: "term"; text: string; bold?: boolean }
  /**
   * A blank the user fills in. `placeholder` is the hint shown while it is blank;
   * `text` is the user's value, or "" while it is still blank.
   */
  | { kind: "field"; text: string; placeholder: string };

export type Paragraph = Inline[];

/** A numbered clause of the Standard Terms, with its sub-clauses. */
export interface Clause {
  /** The clause's number as the template writes it: "1.", "1.1", "(a)" or "(i)". */
  label: string;
  /** A section heading ("Service") or clause title ("Access and Use."), if it has one. */
  title?: string;
  /** The clause's own text; empty for a heading-only clause. */
  text: Paragraph;
  children: Clause[];
}

export interface StandardTermsTemplate {
  title: string;
  clauses: Clause[];
  /** The attribution line after the clauses, when the template has one. */
  footer?: Paragraph;
}

export interface PartyDetails {
  name: string;
  title: string;
  company: string;
  noticeAddress: string;
}

export interface DocumentSection {
  heading: string;
  hint?: string;
  paragraphs: Paragraph[];
}

export interface PartyRow {
  label: string;
  /** One value per party; "" for lines left blank for signing. */
  values: [string, string];
}

/** A completed agreement, ready to render as HTML or PDF: a Cover Page, then the Standard Terms. */
export interface LegalDocument {
  title: string;
  intro: Paragraph;
  sections: DocumentSection[];
  signingStatement: Paragraph;
  partyColumns: [string, string];
  partyRows: PartyRow[];
  coverFooter: Paragraph;
  termsTitle: string;
  clauses: Clause[];
  termsFooter?: Paragraph;
}
