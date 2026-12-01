# Prelegal frontend

A Next.js app for creating legal agreements. It currently has the **Mutual NDA Creator**: fill in the key terms and both parties' details, see the completed agreement update as you type, and download it as a PDF.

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

The agreement text comes from the Common Paper templates in the repository's [`templates/`](../templates) directory (CC BY 4.0). They are read when the page is built, so run the app from this `frontend/` directory inside the full repository.

1. `lib/nda/load.ts` reads `Mutual-NDA-coverpage.md` and `Mutual-NDA.md`.
2. `lib/nda/parse.ts` parses them into a document model (`lib/nda/types.ts`): Cover Page sections with their blanks and options, the signature table, and the numbered Standard Terms. The build fails if a template's structure no longer matches.
3. `lib/nda/fill.ts` fills that model from the form data. User input always stays plain text and is never parsed as markup.
4. The filled document is rendered twice from the same model: as HTML for the live preview (`components/nda/NdaPreview.tsx`) and as a PDF (`components/nda/NdaPdf.tsx`, using `@react-pdf/renderer`). The PDF is generated in the browser, and the renderer is only loaded when the user clicks **Download PDF**.

## Known limitations

- The PDF uses Noto Serif (bundled in `public/fonts`, SIL Open Font License), which covers Latin, Greek and Cyrillic scripts. Characters it can't show, such as Chinese, Japanese or emoji, are listed in a warning above the preview and are missing from the PDF.
- Signature and date lines are left blank for the parties to sign.
