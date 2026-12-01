import type { NdaFormData } from "./types";

/** The PDF's font, served from public/fonts. Noto Serif covers Latin, Greek and Cyrillic scripts. */
export const PDF_FONT = {
  family: "Noto Serif",
  regular: "NotoSerif-Regular.ttf",
  bold: "NotoSerif-Bold.ttf",
} as const;

/** Sorted, inclusive [first, last] Unicode code point ranges. */
export type CodePointRanges = [number, number][];

/** Groups code points into ranges, e.g. [65, 66, 67, 97] → [[65, 67], [97, 97]]. */
export function toRanges(codePoints: Iterable<number>): CodePointRanges {
  const ranges: CodePointRanges = [];
  for (const codePoint of [...new Set(codePoints)].sort((a, b) => a - b)) {
    const last = ranges.at(-1);
    if (last && codePoint === last[1] + 1) last[1] = codePoint;
    else ranges.push([codePoint, codePoint]);
  }
  return ranges;
}

function inRanges(codePoint: number, ranges: CodePointRanges): boolean {
  return ranges.some(([first, last]) => codePoint >= first && codePoint <= last);
}

/**
 * Characters in the user's answers that the PDF font cannot show, in the order typed and
 * without repeats. Each is a whole user-perceived character, so an emoji is reported once.
 * Whitespace is ignored because the PDF layout handles it rather than the font.
 */
export function unsupportedCharacters(data: NdaFormData, supported: CodePointRanges): string[] {
  const text = [
    data.purpose,
    data.governingLaw,
    data.jurisdiction,
    data.modifications,
    ...data.parties.flatMap((party) => [party.name, party.title, party.company, party.noticeAddress]),
  ].join(" ");

  const unsupported = new Set<string>();
  for (const { segment } of new Intl.Segmenter().segment(text)) {
    const missing = [...segment].some(
      (char) => !/\s/.test(char) && !inRanges(char.codePointAt(0)!, supported),
    );
    if (missing) unsupported.add(segment);
  }
  return [...unsupported];
}
