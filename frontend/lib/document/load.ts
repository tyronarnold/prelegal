import { readFileSync } from "node:fs";
import path from "node:path";
import * as fontkit from "fontkit";
import { parseCoverPage } from "@/lib/nda/parse";
import type { NdaTemplates } from "@/lib/nda/types";
import { parseStandardTerms } from "./parseTerms";
import { PDF_FONT, toRanges, type CodePointRanges } from "./pdfFont";
import { NDA_ID, type DocumentLibrary, type KeyTerm, type TermsDocumentTemplate } from "./library";

/**
 * The project root, which holds templates/, catalog.json and documents.json (the same files the
 * backend reads in backend/app/documents/registry.py).
 */
const PROJECT_DIR = path.join(process.cwd(), "..");

/** Where the PDF font files are served from (public/fonts). */
const FONTS_DIR = path.join(process.cwd(), "public", "fonts");

// The page is prerendered, so these files are read at build time and never needed by the
// deployed server; turbopackIgnore stops Turbopack tracing the whole project for them.

function readProjectFile(file: string): string {
  return readFileSync(path.join(/* turbopackIgnore: true */ PROJECT_DIR, file), "utf-8");
}

interface CatalogFile {
  source: string;
  license: string;
  licenseUrl: string;
  templates: { name: string; description: string; filename: string }[];
}

interface DocumentsFile {
  documents: { id: string; template: string; parties?: [string, string]; keyTerms?: KeyTerm[] }[];
}

/** Reads and parses the Mutual NDA templates. Server-only. */
export function loadNdaTemplates(): NdaTemplates {
  return {
    coverPage: parseCoverPage(readProjectFile("templates/Mutual-NDA-coverpage.md")),
    standardTerms: parseStandardTerms(readProjectFile("templates/Mutual-NDA.md"), "Mutual NDA"),
  };
}

/** Reads every document Prelegal can draft, with its parsed templates. Server-only. */
export function loadLibrary(): DocumentLibrary {
  const catalog: CatalogFile = JSON.parse(readProjectFile("catalog.json"));
  const { documents }: DocumentsFile = JSON.parse(readProjectFile("documents.json"));

  const ids = documents.map((document) => document.id);
  const repeated = ids.find((id, i) => ids.indexOf(id) !== i);
  if (repeated) throw new Error(`documents.json lists ${repeated} twice.`);

  const others: Record<string, TermsDocumentTemplate> = {};
  const catalogDocuments = documents.map(({ id, template, parties, keyTerms }) => {
    const entry = catalog.templates.find((candidate) => candidate.filename === template);
    if (!entry) throw new Error(`${template} is not in catalog.json.`);
    const { name, description } = entry;
    if (id !== NDA_ID) {
      if (!parties || !keyTerms) throw new Error(`${id} needs its parties and Key Terms.`);
      const standardTerms = parseStandardTerms(readProjectFile(template), name);
      others[id] = { id, name, description, parties, keyTerms, standardTerms };
    }
    return { id, name, description };
  });

  return {
    catalog: catalogDocuments,
    nda: loadNdaTemplates(),
    others,
    attribution: { source: catalog.source, license: catalog.license, licenseUrl: catalog.licenseUrl },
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
