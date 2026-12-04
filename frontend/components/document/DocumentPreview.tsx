import type { Clause, LegalDocument } from "@/lib/document/types";
import { InlineRuns } from "./InlineRuns";

/** Indentation of nested clauses: "1.1" sits under "1.", "(a)" under "1.1", "(i)" under "(a)". */
const NESTED_INDENT = ["", "", "pl-6", "pl-6"];

/** A numbered clause and its sub-clauses. Top-level clauses with a title are section headings. */
function ClauseItem({ clause, depth }: { clause: Clause; depth: number }) {
  const isHeading = depth === 0 && clause.title !== undefined;
  return (
    <li className={NESTED_INDENT[depth] ?? "pl-6"}>
      {isHeading ? (
        <h3 className="mt-2 font-bold">
          {clause.label} {clause.title}
          {clause.text.length > 0 && (
            <span className="font-normal">
              {" "}
              <InlineRuns runs={clause.text} />
            </span>
          )}
        </h3>
      ) : (
        <p className="flex gap-2">
          <span className="shrink-0 tabular-nums">{clause.label}</span>
          <span>
            {clause.title && <strong>{clause.title} </strong>}
            <InlineRuns runs={clause.text} />
          </span>
        </p>
      )}
      {clause.children.length > 0 && <ClauseList clauses={clause.children} depth={depth + 1} />}
    </li>
  );
}

function ClauseList({ clauses, depth }: { clauses: Clause[]; depth: number }) {
  return (
    <ol className="mt-2 space-y-2">
      {clauses.map((clause) => (
        <ClauseItem key={clause.label} clause={clause} depth={depth} />
      ))}
    </ol>
  );
}

/** A completed agreement as a printable-looking page: the Cover Page, then the Standard Terms. */
export function DocumentPreview({ doc }: { doc: LegalDocument }) {
  return (
    <article className="space-y-8 bg-white px-6 py-10 font-serif text-[15px] leading-relaxed text-zinc-900 shadow-sm ring-1 ring-zinc-200 sm:px-12">
      <section className="space-y-5">
        <h2 className="text-center text-2xl font-bold">{doc.title}</h2>
        <p>
          <InlineRuns runs={doc.intro} />
        </p>

        {doc.sections.map((section) => (
          <div key={section.heading}>
            <h3 className="font-bold">{section.heading}</h3>
            {section.hint && <p className="text-sm text-zinc-500">{section.hint}</p>}
            {section.paragraphs.map((paragraph, i) => (
              <p key={i} className="mt-1 whitespace-pre-line">
                <InlineRuns runs={paragraph} />
              </p>
            ))}
          </div>
        ))}

        <p>
          <InlineRuns runs={doc.signingStatement} />
        </p>

        <table className="w-full table-fixed border-collapse text-sm">
          <thead>
            <tr>
              <th className="w-1/4 border border-zinc-300 p-2" />
              {doc.partyColumns.map((column) => (
                <th key={column} className="border border-zinc-300 p-2 text-center">
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {doc.partyRows.map((row) => (
              <tr key={row.label}>
                <th scope="row" className="border border-zinc-300 p-2 text-left font-semibold">
                  {row.label}
                </th>
                {row.values.map((value, i) => (
                  <td
                    key={i}
                    className="h-10 border border-zinc-300 p-2 break-words whitespace-pre-line"
                  >
                    {value}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>

        <p className="text-xs text-zinc-500">
          <InlineRuns runs={doc.coverFooter} />
        </p>
      </section>

      <hr className="border-zinc-300" />

      <section className="space-y-4">
        <h2 className="text-center text-xl font-bold">{doc.termsTitle}</h2>
        <ClauseList clauses={doc.clauses} depth={0} />
        {doc.termsFooter && (
          <p className="text-xs text-zinc-500">
            <InlineRuns runs={doc.termsFooter} />
          </p>
        )}
      </section>
    </article>
  );
}
