import { Fragment } from "react";
import type { Paragraph } from "@/lib/document/types";

/** Renders a paragraph's inline runs as HTML. User values are rendered as text, never as markup. */
export function InlineRuns({ runs }: { runs: Paragraph }) {
  return runs.map((run, i) => {
    switch (run.kind) {
      case "bold":
        return <strong key={i}>{run.text}</strong>;
      case "link":
        return (
          <a key={i} href={run.href} target="_blank" rel="noreferrer" className="underline">
            {run.text}
          </a>
        );
      case "term":
        return (
          <span
            key={i}
            className={`underline decoration-dotted underline-offset-2${run.bold ? " font-bold" : ""}`}
          >
            {run.text}
          </span>
        );
      case "field":
        return run.text ? (
          <span key={i} className="rounded-sm bg-sky-50 px-0.5 text-sky-950">
            {run.text}
          </span>
        ) : (
          <span key={i} className="rounded-sm bg-amber-100 px-1 text-amber-900">
            [{run.placeholder}]
          </span>
        );
      default:
        return <Fragment key={i}>{run.text}</Fragment>;
    }
  });
}
