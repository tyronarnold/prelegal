import type { Inline, Paragraph } from "./types";

/**
 * Inline markup in the Common Paper templates, in priority order: bold markers, a span opening
 * (its attributes captured), a span closing, a markdown link, an autolink, and a bracketed
 * placeholder (a `[...]` not followed by `(`, so links are not mistaken for one).
 */
const TOKEN =
  /\*\*|<span\b([^>]*)>|<\/span>|\[([^\]]+)\]\(([^)]+)\)|<(https?:\/\/[^>\s]+)>|\[([^\]]+)\](?!\()/g;

/** Spans that mark a reference to a defined term: coverpage_link, keyterms_link, sow_link, etc. */
const TERM_SPAN = /class="[a-z]+_link"/;

/** Invisible direction marks that some templates contain. */
const DIRECTION_MARKS = /[‎‏]/g;

/** Links written without a scheme (e.g. "commonpaper.com/...") would otherwise be relative. */
function absoluteHref(href: string): string {
  return /^[a-z][a-z+.-]*:|^[/#]/i.test(href) ? href : `https://${href}`;
}

function sameStyle(a: Inline, b: Inline): boolean {
  if (a.kind === "term" && b.kind === "term") return a.bold === b.bold;
  return a.kind === b.kind && (a.kind === "text" || a.kind === "bold");
}

/**
 * Parses one line of template markdown into inline runs. Bold can contain term references
 * (a term inside bold is marked `bold`); anchor spans such as `<span id="1.2">` are dropped,
 * keeping their text.
 */
export function parseInline(source: string): Paragraph {
  const runs: Paragraph = [];
  let bold = false;
  const spans: ("term" | "anchor")[] = [];

  function addText(text: string) {
    if (!text) return;
    const inTerm = spans.includes("term");
    const run: Inline = inTerm
      ? { kind: "term", text, ...(bold && { bold: true }) }
      : { kind: bold ? "bold" : "text", text };
    // Anchor spans split text into pieces; join pieces that look the same.
    const last = runs.at(-1);
    if (last && sameStyle(last, run)) last.text += text;
    else runs.push(run);
  }

  const text = source.replace(DIRECTION_MARKS, "");
  let last = 0;
  for (const match of text.matchAll(TOKEN)) {
    addText(text.slice(last, match.index));
    last = match.index + match[0].length;
    const [token, spanAttributes, linkText, href, autolink, placeholder] = match;

    if (token === "**") bold = !bold;
    else if (spanAttributes !== undefined) spans.push(TERM_SPAN.test(spanAttributes) ? "term" : "anchor");
    else if (token === "</span>") spans.pop();
    else if (linkText !== undefined) runs.push({ kind: "link", text: linkText, href: absoluteHref(href) });
    else if (autolink !== undefined) runs.push({ kind: "link", text: autolink, href: autolink });
    else runs.push({ kind: "field", text: "", placeholder });
  }
  addText(text.slice(last));
  return runs;
}
