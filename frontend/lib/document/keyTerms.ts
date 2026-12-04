import { formatDate, partyRow, SIGNATURE_ROWS } from "./fill";
import type { Attribution, TermsDocumentTemplate } from "./library";
import type { DocumentSection, LegalDocument, Paragraph, PartyDetails } from "./types";

/** The chosen document's Key Term values, by id, and its two parties (TermsFields in the backend). */
export interface TermsFields {
  values: Record<string, string>;
  parties: [PartyDetails, PartyDetails];
}

function blank(value: string, placeholder: string): Paragraph {
  return [{ kind: "field", text: value.trim(), placeholder }];
}

function attributionLine(name: string, attribution: Attribution): Paragraph {
  return [
    { kind: "text", text: `Common Paper ${name} free to use under ` },
    { kind: "link", text: attribution.license, href: attribution.licenseUrl },
    { kind: "text", text: "." },
  ];
}

/**
 * Builds a document's generated Cover Page (its parties and Key Terms) followed by its Standard
 * Terms. A blank effective date shows `today` (yyyy-mm-dd), as the Mutual NDA does.
 */
export function buildKeyTermsDocument(
  template: TermsDocumentTemplate,
  fields: TermsFields,
  today: string,
  attribution: Attribution,
): LegalDocument {
  const { name, parties: roles, keyTerms, standardTerms } = template;

  const partySections: DocumentSection[] = roles.map((role, i) => ({
    heading: role,
    paragraphs: [blank(fields.parties[i].company, `${role} company name`)],
  }));

  const termSections: DocumentSection[] = keyTerms.map((term) => {
    const value = fields.values[term.id] ?? "";
    return {
      heading: term.label,
      hint: term.optional ? `${term.description} Optional.` : term.description,
      paragraphs: [
        term.id === "effectiveDate"
          ? blank(formatDate(value || today), "Effective date")
          : blank(value, term.optional ? "Fill in, or None" : "Fill in"),
      ],
    };
  });

  return {
    title: name,
    intro: [
      {
        kind: "text",
        text:
          `This ${name} consists of these Key Terms and the ${standardTerms.title} Standard Terms ` +
          "below. Where the Standard Terms refer to the Cover Page, Order Form, Key Terms or a " +
          "similar document, they mean these Key Terms.",
      },
    ],
    sections: [...partySections, ...termSections],
    signingStatement: [
      { kind: "text", text: `By signing below, each party agrees to enter into this ${name}.` },
    ],
    partyColumns: [roles[0].toUpperCase(), roles[1].toUpperCase()],
    partyRows: SIGNATURE_ROWS.map((label) => partyRow(label, fields.parties)),
    coverFooter: attributionLine(name, attribution),
    termsTitle: `${standardTerms.title} Standard Terms`,
    clauses: standardTerms.clauses,
    termsFooter: standardTerms.footer ?? attributionLine(name, attribution),
  };
}
