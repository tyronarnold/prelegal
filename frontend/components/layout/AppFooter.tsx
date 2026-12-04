import { DRAFT_DISCLAIMER } from "@/lib/document/disclaimer";
import type { Attribution } from "@/lib/document/library";

/** The foot of every page: the draft disclaimer and where the templates come from. */
export function AppFooter({ attribution }: { attribution: Attribution }) {
  return (
    <footer className="mt-12 border-t border-zinc-200 bg-white">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-3 px-4 py-6 text-xs leading-relaxed text-zinc-500 sm:flex-row sm:items-start sm:justify-between sm:px-6">
        <p className="max-w-2xl">
          <strong className="font-semibold text-zinc-700">Disclaimer:</strong> {DRAFT_DISCLAIMER}
        </p>
        <p className="shrink-0">
          Templates from{" "}
          <a href={attribution.source} className="font-medium text-brand-blue hover:underline">
            Common Paper
          </a>
          , licensed{" "}
          <a href={attribution.licenseUrl} className="font-medium text-brand-blue hover:underline">
            {attribution.license}
          </a>
          .
        </p>
      </div>
    </footer>
  );
}
