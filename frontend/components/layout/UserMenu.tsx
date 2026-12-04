"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useEscapeKey } from "@/components/ui/Modal";
import { ChevronDownIcon, FolderIcon, SignOutIcon } from "@/components/ui/icons";

const itemClass =
  "flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-sm text-zinc-700 " +
  "hover:bg-zinc-100 hover:text-zinc-900 focus:bg-zinc-100 focus:outline-none";

/**
 * The signed-in user's menu in the header: who they are, their documents, and signing out. It is
 * a disclosure (a button that shows a panel of ordinary buttons), so Tab moves through it.
 */
export function UserMenu({
  email,
  onOpenDocuments,
  onSignOut,
}: {
  email: string;
  onOpenDocuments: () => void;
  onSignOut: () => void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  useEscapeKey(() => {
    setOpen(false);
    buttonRef.current?.focus();
  }, open);

  // A click anywhere outside the menu closes it.
  useEffect(() => {
    if (!open) return;
    function handlePointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [open]);

  function choose(action: () => void) {
    setOpen(false);
    action();
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((value) => !value)}
        className="flex items-center gap-2 rounded-full py-1 pr-2 pl-1 text-sm text-white transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-brand-yellow"
      >
        <span
          aria-hidden="true"
          className="flex size-8 items-center justify-center rounded-full bg-brand-yellow font-semibold text-brand-navy uppercase"
        >
          {email.charAt(0) || "?"}
        </span>
        <span className="hidden max-w-48 truncate sm:inline">{email}</span>
        <span className="sr-only sm:hidden">Account menu for {email}</span>
        <ChevronDownIcon className={`size-4 text-white/70 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div
          id={menuId}
          className="absolute right-0 z-40 mt-2 w-64 origin-top-right rounded-xl bg-white p-1.5 shadow-xl ring-1 ring-black/5"
        >
          <div className="border-b border-zinc-100 px-3 pt-2 pb-3">
            <p className="text-xs text-zinc-500">Signed in as</p>
            <p className="truncate text-sm font-medium text-zinc-900">{email}</p>
          </div>
          <div className="pt-1.5">
            <button type="button" className={itemClass} onClick={() => choose(onOpenDocuments)}>
              <FolderIcon className="size-4 text-zinc-400" />
              My documents
            </button>
            <button type="button" className={itemClass} onClick={() => choose(onSignOut)}>
              <SignOutIcon className="size-4 text-zinc-400" />
              Sign out
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
