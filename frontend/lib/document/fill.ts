import type { LegalDocument, PartyDetails, PartyRow } from "./types";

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

/** Number of Cover Page blanks the user has not filled in yet. */
export function countBlanks(doc: LegalDocument): number {
  return doc.sections
    .flatMap((section) => section.paragraphs.flat())
    .filter((run) => run.kind === "field" && !run.text).length;
}

/**
 * e.g. "Mutual-NDA-Acme-Inc-Globex-LLC.pdf" for `shortName` "Mutual NDA", or "Mutual-NDA.pdf"
 * before the companies are known.
 */
export function pdfFileName(shortName: string, parties: readonly PartyDetails[]): string {
  const slug = (value: string) => value.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return [shortName, ...parties.map((party) => party.company)].map(slug).filter(Boolean).join("-") + ".pdf";
}

export function emptyParties(): [PartyDetails, PartyDetails] {
  const empty = (): PartyDetails => ({ name: "", title: "", company: "", noticeAddress: "" });
  return [empty(), empty()];
}

/** The signature table's rows, as on the Mutual NDA's Cover Page. */
export const SIGNATURE_ROWS = ["Signature", "Print Name", "Title", "Company", "Notice Address", "Date"] as const;

/** The party detail each row shows; the others stay blank for signing. */
const PARTY_ROW_FIELDS: Partial<Record<(typeof SIGNATURE_ROWS)[number], keyof PartyDetails>> = {
  "Print Name": "name",
  Title: "title",
  Company: "company",
  "Notice Address": "noticeAddress",
};

/** One row of the signature table, e.g. "Print Name" with each party's signer, trimmed. */
export function partyRow(label: string, parties: readonly [PartyDetails, PartyDetails]): PartyRow {
  const field = PARTY_ROW_FIELDS[label as (typeof SIGNATURE_ROWS)[number]];
  return { label, values: field ? [parties[0][field].trim(), parties[1][field].trim()] : ["", ""] };
}
