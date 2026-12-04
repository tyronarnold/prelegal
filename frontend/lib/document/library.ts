import type { NdaTemplates } from "@/lib/nda/types";
import type { StandardTermsTemplate } from "./types";

/** The Mutual NDA's id in documents.json. It has its own Cover Page template and typed fields. */
export const NDA_ID = "mutual-nda";

/** A Key Term a document's Standard Terms refer to (documents.json). */
export interface KeyTerm {
  id: string;
  label: string;
  description: string;
  optional?: boolean;
}

/** A document Prelegal can draft, as the picker lists it (names and descriptions from catalog.json). */
export interface CatalogDocument {
  id: string;
  name: string;
  description: string;
}

/** A document other than the Mutual NDA: its parties, Key Terms and parsed Standard Terms. */
export interface TermsDocumentTemplate extends CatalogDocument {
  /** The two party roles, e.g. ["Customer", "Provider"]. */
  parties: [string, string];
  keyTerms: KeyTerm[];
  standardTerms: StandardTermsTemplate;
}

/** Where the templates come from and their license (catalog.json). */
export interface Attribution {
  source: string;
  license: string;
  licenseUrl: string;
}

/** Everything the page needs to draft any document, read at build time (lib/document/load.ts). */
export interface DocumentLibrary {
  /** Every document, in documents.json order. */
  catalog: CatalogDocument[];
  nda: NdaTemplates;
  /** The other documents, by id. */
  others: Record<string, TermsDocumentTemplate>;
  attribution: Attribution;
}
