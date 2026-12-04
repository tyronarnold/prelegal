import { buildNdaDocument, defaultFormData } from "@/lib/nda/fill";
import type { NdaFormData } from "@/lib/nda/types";
import { emptyParties, pdfFileName } from "./fill";
import { buildKeyTermsDocument, type TermsFields } from "./keyTerms";
import { NDA_ID, type DocumentLibrary } from "./library";
import type { LegalDocument, PartyDetails } from "./types";

/**
 * What the chat works on (ChatState in backend/app/documents/conversation.py): the chosen
 * document, or null before the user has chosen one, and the fields of the NDA and of whichever
 * other document is chosen. The backend returns it whole after each turn.
 */
export interface ChatState {
  documentId: string | null;
  nda: NdaFormData;
  terms: TermsFields;
}

export function initialState(library: DocumentLibrary): ChatState {
  return {
    documentId: null,
    nda: defaultFormData(library.nda),
    terms: { values: {}, parties: emptyParties() },
  };
}

/** The chosen document, filled in, or null before one is chosen. Blank effective dates show `today`. */
export function buildDocument(library: DocumentLibrary, state: ChatState, today: string): LegalDocument | null {
  if (state.documentId === null) return null;
  if (state.documentId === NDA_ID) {
    return buildNdaDocument(library.nda, { ...state.nda, effectiveDate: state.nda.effectiveDate || today });
  }
  const template = library.others[state.documentId];
  return template ? buildKeyTermsDocument(template, state.terms, today, library.attribution) : null;
}

/** The download's file name, e.g. "Pilot-Agreement-Acme-Inc-Beta-LLC.pdf". */
export function documentFileName(library: DocumentLibrary, state: ChatState): string {
  if (state.documentId === NDA_ID) return pdfFileName("Mutual NDA", state.nda.parties);
  const name = library.catalog.find((entry) => entry.id === state.documentId)?.name ?? "Agreement";
  return pdfFileName(name, state.terms.parties);
}

/** Everything the user has typed into the chosen document, to check the PDF font can show it. */
export function userText(state: ChatState): string[] {
  const parties = (list: readonly PartyDetails[]) =>
    list.flatMap((party) => [party.name, party.title, party.company, party.noticeAddress]);
  if (state.documentId === NDA_ID) {
    const { purpose, governingLaw, jurisdiction, modifications } = state.nda;
    return [purpose, governingLaw, jurisdiction, modifications, ...parties(state.nda.parties)];
  }
  if (state.documentId === null) return [];
  return [...Object.values(state.terms.values), ...parties(state.terms.parties)];
}
