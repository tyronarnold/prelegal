import { parseInline } from "./parseInline";
import type { Clause, Paragraph, StandardTermsTemplate } from "./types";

/** A numbered list item: indentation, then its number or letter, then its text. */
const LIST_ITEM = /^( *)(\d+|[a-z]+)\.(?:\s+(.*))?$/;

/** Each nesting level of the templates' lists is indented by four spaces. */
const INDENT = 4;

/** A section heading or clause title at the start of an item, e.g. `<span class="header_3" id="1.1">Access.</span>`. */
const HEADER_SPAN = /^<span class="header_[23]"[^>]*>(.*?)<\/span>\s*/;

/**
 * The number shown for a clause, as the template writes it, so cross-references such as
 * "Section 5.2(a)" still match: "5." at the top level, then "5.2", "(a)" and "(i)".
 */
function clauseLabel(depth: number, marker: string, parentMarker: string | undefined): string {
  if (depth === 0) return `${marker}.`;
  if (depth === 1) return `${parentMarker}.${marker}`;
  return `(${marker})`;
}

function splitTitle(content: string): { title?: string; text: string } {
  const header = content.match(HEADER_SPAN);
  if (!header) return { text: content };
  let rest = content.slice(header[0].length);
  let title = header[1].trim();
  // One template puts a title's closing period after the span.
  if (rest.startsWith(".")) {
    title += ".";
    rest = rest.slice(1).trimStart();
  }
  return { title, text: rest };
}

function isPlainText(paragraph: Paragraph): boolean {
  return paragraph.every((run) => run.kind === "text");
}

/**
 * A top-level item with sub-clauses but no heading markup (e.g. "11. Definitions") is a heading.
 * A top-level item without sub-clauses, like the Mutual NDA's, stays a numbered paragraph.
 */
function promoteHeadings(clauses: Clause[]) {
  for (const clause of clauses) {
    if (!clause.title && clause.children.length > 0 && isPlainText(clause.text)) {
      clause.title = clause.text.map((run) => run.text).join("");
      clause.text = [];
    }
  }
}

/**
 * Parses a Standard Terms template: `# Title`, then a numbered list nested by four spaces per
 * level, then an optional unindented footer line.
 */
export function parseStandardTerms(markdown: string, name: string): StandardTermsTemplate {
  let title: string | undefined;
  let footer: Paragraph | undefined;
  const clauses: Clause[] = [];
  /** The open clause at each depth, with its marker, for nesting and numbering. */
  const open: { clause: Clause; marker: string }[] = [];

  for (const raw of markdown.split(/\r?\n/)) {
    const line = raw.trimEnd();
    if (!line.trim()) continue;

    const item = line.match(LIST_ITEM);
    if (line.startsWith("# ")) {
      title = line.slice(2).trim();
    } else if (item) {
      const depth = Math.min(Math.floor(item[1].length / INDENT), open.length);
      const marker = item[2];
      const { title: clauseTitle, text } = splitTitle((item[3] ?? "").trim());
      const clause: Clause = {
        label: clauseLabel(depth, marker, open[depth - 1]?.marker),
        ...(clauseTitle && { title: clauseTitle }),
        text: parseInline(text),
        children: [],
      };
      open.length = depth;
      (depth === 0 ? clauses : open[depth - 1].clause.children).push(clause);
      open.push({ clause, marker });
    } else if (/^\s/.test(line) && open.length > 0) {
      // An indented line that is not a list item continues the clause above it.
      const clause = open[open.length - 1].clause;
      clause.text = [...clause.text, { kind: "text", text: " " }, ...parseInline(line.trim())];
    } else {
      footer = parseInline(line.trim());
    }
  }

  if (!title) throw new Error(`The ${name} Standard Terms template is missing its title.`);
  if (clauses.length === 0) throw new Error(`The ${name} Standard Terms template has no clauses.`);
  promoteHeadings(clauses);
  return { title, clauses, ...(footer && { footer }) };
}
