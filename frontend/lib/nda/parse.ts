import type {
  CoverPageTemplate,
  CoverSectionTemplate,
  Paragraph,
  StandardTermsTemplate,
} from "./types";

/**
 * Inline markup used by the Common Paper templates, in priority order:
 * bold, Cover Page term reference, markdown link, bracketed placeholder.
 * A placeholder is a `[...]` that is not followed by `(`, so links are not mistaken for one.
 */
const INLINE_TOKEN =
  /\*\*(.+?)\*\*|<span class="coverpage_link">(.+?)<\/span>|\[([^\]]+)\]\(([^)]+)\)|\[([^\]]+)\](?!\()/g;

/** Parses one line of template markdown into inline runs. */
export function parseInline(source: string): Paragraph {
  const runs: Paragraph = [];
  let last = 0;
  for (const match of source.matchAll(INLINE_TOKEN)) {
    if (match.index > last) {
      runs.push({ kind: "text", text: source.slice(last, match.index) });
    }
    const [, bold, term, linkText, href, placeholder] = match;
    if (bold !== undefined) runs.push({ kind: "bold", text: bold });
    else if (term !== undefined) runs.push({ kind: "term", text: term });
    else if (linkText !== undefined) runs.push({ kind: "link", text: linkText, href });
    else runs.push({ kind: "field", text: "", placeholder });
    last = match.index + match[0].length;
  }
  if (last < source.length) {
    runs.push({ kind: "text", text: source.slice(last) });
  }
  return runs;
}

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

/** Parses templates/Mutual-NDA.md (the Standard Terms). */
export function parseStandardTerms(markdown: string): StandardTermsTemplate {
  let title: string | undefined;
  let footer: Paragraph | undefined;
  const clauses: Paragraph[] = [];

  for (const raw of markdown.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;

    const clause = line.match(/^\d+\.\s+(.*)$/);
    if (line.startsWith("# ")) title = line.slice(2).trim();
    else if (clause) clauses.push(parseInline(clause[1]));
    else footer = parseInline(line);
  }

  if (clauses.length === 0) {
    throw new Error("Mutual NDA Standard Terms template has no clauses.");
  }
  return {
    title: required(title, "Standard Terms title"),
    clauses,
    footer: required(footer, "Standard Terms footer"),
  };
}
