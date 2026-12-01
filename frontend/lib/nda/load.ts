import { readFileSync } from "node:fs";
import path from "node:path";
import * as fontkit from "fontkit";
import { parseCoverPage, parseStandardTerms } from "./parse";
import { PDF_FONT, toRanges, type CodePointRanges } from "./pdfFont";
import type { NdaTemplates } from "./types";

/** The repository's shared templates directory (listed in catalog.json in the repo root). */
const TEMPLATES_DIR = path.join(process.cwd(), "..", "templates");

/** Where the PDF font files are served from (public/fonts). */
const FONTS_DIR = path.join(process.cwd(), "public", "fonts");

// The page is prerendered, so these files are read at build time and never needed by the
// deployed server; turbopackIgnore stops Turbopack tracing the whole project for them.

function readTemplate(file: string): string {
  return readFileSync(path.join(/* turbopackIgnore: true */ TEMPLATES_DIR, file), "utf-8");
}

/** Reads and parses the Mutual NDA templates. Server-only. */
export function loadNdaTemplates(): NdaTemplates {
  return {
    coverPage: parseCoverPage(readTemplate("Mutual-NDA-coverpage.md")),
    standardTerms: parseStandardTerms(readTemplate("Mutual-NDA.md")),
  };
}

/** File system path of a PDF font file. Server-only. */
export function pdfFontPath(file: string): string {
  return path.join(/* turbopackIgnore: true */ FONTS_DIR, file);
}

/** The characters both PDF font weights can show. Server-only. */
export function loadPdfFontCoverage(): CodePointRanges {
  const [regular, bold] = [PDF_FONT.regular, PDF_FONT.bold].map((file) => {
    const font = fontkit.openSync(pdfFontPath(file));
    if ("fonts" in font) throw new Error(`${file} is a font collection, not a single font.`);
    return new Set(font.characterSet);
  });
  return toRanges([...regular].filter((codePoint) => bold.has(codePoint)));
}
