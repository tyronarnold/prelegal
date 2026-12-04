/** Shared Tailwind class lists, so buttons and fields look the same on every screen. */

const button =
  "inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold " +
  "transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 " +
  "disabled:cursor-not-allowed disabled:opacity-60";

/** The main action of a screen, such as submitting a form (brand purple). */
export const primaryButton = `${button} bg-brand-purple text-white shadow-sm hover:bg-brand-purple/90 focus-visible:outline-brand-purple`;

/** A secondary action beside a primary one. */
export const secondaryButton = `${button} bg-white text-zinc-800 shadow-sm ring-1 ring-zinc-300 ring-inset hover:bg-zinc-50 focus-visible:outline-brand-blue`;

/** A destructive action, such as deleting a document. */
export const dangerButton = `${button} bg-red-600 text-white shadow-sm hover:bg-red-700 focus-visible:outline-red-600`;

export const inputClass =
  "block w-full rounded-lg border-0 bg-white px-3 py-2.5 text-zinc-900 shadow-sm ring-1 ring-zinc-300 ring-inset " +
  "placeholder:text-zinc-400 focus:ring-2 focus:ring-brand-blue focus:outline-none";

export const errorBox = "rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800 ring-1 ring-red-200 ring-inset";
