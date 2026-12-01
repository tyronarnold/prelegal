import { readFileSync } from "node:fs";
import path from "node:path";
import { parseCoverPage, parseStandardTerms } from "./parse";
import type { NdaTemplates } from "./types";

/** The repository's shared templates directory (listed in catalog.json in the repo root). */
const TEMPLATES_DIR = path.join(process.cwd(), "..", "templates");

function readTemplate(file: string): string {
  // The page is prerendered, so the templates are read at build time and never needed by
  // the deployed server; turbopackIgnore stops Turbopack tracing the whole project for this.
  return readFileSync(path.join(/* turbopackIgnore: true */ TEMPLATES_DIR, file), "utf-8");
}

/** Reads and parses the Mutual NDA templates. Server-only. */
export function loadNdaTemplates(): NdaTemplates {
  return {
    coverPage: parseCoverPage(readTemplate("Mutual-NDA-coverpage.md")),
    standardTerms: parseStandardTerms(readTemplate("Mutual-NDA.md")),
  };
}
