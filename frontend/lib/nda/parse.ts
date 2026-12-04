import { parseInline } from "@/lib/document/parseInline";
import type { Paragraph } from "@/lib/document/types";
import type { CoverPageTemplate, CoverSectionTemplate } from "./types";

const LABEL = /<label>(.*?)<\/label>/;

function splitTableRow(line: string): string[] {
  return line
    .split("|")
    .map((cell) => cell.trim())
    .filter(Boolean);
}

function required<T>(value: T | undefined, what: string): T {
  if (value === undefined) {
    throw new Error(`Mutual NDA template is missing its ${what}.`);
  }
  return value;
}

/** Parses templates/Mutual-NDA-coverpage.md. */
export function parseCoverPage(markdown: string): CoverPageTemplate {
  let title: string | undefined;
  let intro: Paragraph | undefined;
  let signingStatement: Paragraph | undefined;
  let footer: Paragraph | undefined;
  let partyColumns: [string, string] | undefined;
  const partyRows: string[] = [];
  const sections: CoverSectionTemplate[] = [];
  let current: CoverSectionTemplate | undefined;

  for (const raw of markdown.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;

    if (line.startsWith("### ")) {
      current = { heading: line.slice(4).trim(), body: [], options: [] };
      sections.push(current);
    } else if (line.startsWith("## ")) {
      // "USING THIS MUTUAL NON-DISCLOSURE AGREEMENT": a heading for the intro.
    } else if (line.startsWith("# ")) {
      title = line.slice(2).trim();
    } else if (line.startsWith("|")) {
      const cells = splitTableRow(line);
      if (!partyColumns) {
        partyColumns = [cells[0], cells[1]];
      } else if (!/^:?-+/.test(cells[0])) {
        partyRows.push(cells[0].replace(LABEL, "").trim());
      }
    } else if (line.startsWith("<label>") && current) {
      current.hint = line.match(LABEL)?.[1];
    } else if (/^- \[[ x]\]/.test(line) && current) {
      current.options.push(parseInline(line.replace(/^- \[[ x]\]\s*/, "")));
    } else if (!current) {
      intro = parseInline(line);
    } else if (partyColumns) {
      footer = parseInline(line);
    } else if (line.startsWith("By signing")) {
      signingStatement = parseInline(line);
    } else {
      current.body.push(parseInline(line));
    }
  }

  return {
    title: required(title, "title"),
    intro: required(intro, "introduction"),
    sections,
    signingStatement: required(signingStatement, "signing statement"),
    partyColumns: required(partyColumns, "signature table"),
    partyRows,
    footer: required(footer, "footer"),
  };
}
