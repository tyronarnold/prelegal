# Prelegal frontend

A Next.js app for drafting legal agreements. The user chats with an AI assistant, which picks one of the Common Paper documents and fills in its terms and both parties' details. The completed agreement updates as they chat and can be downloaded as a PDF.

## Getting started

```bash
npm install
npm run dev      # http://localhost:3000
```

| Script | What it does |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Production build (the page is prerendered as static HTML) |
| `npm start` | Serve the production build |
| `npm test` | Run the unit tests (Vitest) |
| `npm run lint` | Lint with ESLint |

## How it works

The agreement text comes from the Common Paper templates in the repository's [`templates/`](../templates) directory (CC BY 4.0). They, `catalog.json` and `documents.json` are read when the page is built, so run the app from this `frontend/` directory inside the full repository.

1. `lib/document/load.ts` reads every document listed in `documents.json`, with its name and description from `catalog.json`.
2. `lib/document/parseTerms.ts` and `parseInline.ts` parse each Standard Terms template into nested, numbered clauses (`lib/document/types.ts`), keeping the template's own numbers so cross-references such as "Section 5.2(a)" still match. `lib/nda/parse.ts` parses the Mutual NDA's Cover Page template. The build fails if a template's structure no longer matches.
3. The Mutual NDA is filled from its own Cover Page (`lib/nda/fill.ts`). Every other document gets a generated Key Terms cover page listing its parties and Key Terms (`lib/document/keyTerms.ts`). User input always stays plain text and is never parsed as markup.
4. The chat (`components/document/DocumentCreator.tsx`) sends the conversation and the current state to `POST /api/chat`; the backend replies with the chosen document and its updated fields (`lib/document/state.ts`).
5. The filled document is rendered twice from the same model: as HTML for the live preview (`components/document/DocumentPreview.tsx`) and as a PDF (`components/document/DocumentPdf.tsx`, using `@react-pdf/renderer`). The PDF is generated in the browser, and the renderer is only loaded when the user clicks **Download PDF**.

## Known limitations

- The PDF uses Noto Serif (bundled in `public/fonts`, SIL Open Font License), which covers Latin, Greek and Cyrillic scripts. Characters it can't show, such as Chinese, Japanese or emoji, are listed in a warning above the preview and are missing from the PDF.
- Signature and date lines are left blank for the parties to sign.
