import type { NdaDocument } from "@/lib/nda/types";
import { InlineRuns } from "./InlineRuns";

/** The completed Mutual NDA as a printable-looking page: Cover Page, then Standard Terms. */
export function NdaPreview({ doc }: { doc: NdaDocument }) {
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
        <ol className="list-decimal space-y-3 pl-6">
          {doc.clauses.map((clause, i) => (
            <li key={i}>
              <InlineRuns runs={clause} />
            </li>
          ))}
        </ol>
        <p className="text-xs text-zinc-500">
          <InlineRuns runs={doc.termsFooter} />
        </p>
      </section>
    </article>
  );
}
