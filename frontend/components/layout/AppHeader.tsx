"use client";

import { LogoMark, PlusIcon } from "@/components/ui/icons";
import type { AuthUser } from "@/lib/auth/api";
import { UserMenu } from "./UserMenu";

const navButton =
  "inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-white/85 " +
  "transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-brand-yellow";

/**
 * The header bar: the Prelegal name, a way to start a new document, and either the signed-in
 * user's menu or buttons to sign in and sign up. Nothing account-related shows until it is known
 * whether anyone is signed in (`user` undefined).
 */
export function AppHeader({
  user,
  onNewDocument,
  onOpenDocuments,
  onSignIn,
  onSignUp,
  onSignOut,
}: {
  user: AuthUser | null | undefined;
  onNewDocument: () => void;
  onOpenDocuments: () => void;
  onSignIn: () => void;
  onSignUp: () => void;
  onSignOut: () => void;
}) {
  return (
    <header className="sticky top-0 z-30 bg-brand-navy text-white shadow-md shadow-brand-navy/20">
      <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex items-center gap-2.5">
          <LogoMark />
          <p className="text-lg font-bold tracking-tight">
            Pre<span className="text-brand-yellow">legal</span>
          </p>
        </div>

        <nav aria-label="Main" className="flex items-center gap-1 sm:gap-2">
          <button type="button" onClick={onNewDocument} className={navButton} aria-label="New document">
            <PlusIcon />
            <span aria-hidden="true">
              New<span className="hidden sm:inline"> document</span>
            </span>
          </button>

          {user && (
            <>
              <span aria-hidden="true" className="mx-1 hidden h-6 w-px bg-white/15 sm:block" />
              <UserMenu email={user.email} onOpenDocuments={onOpenDocuments} onSignOut={onSignOut} />
            </>
          )}

          {user === null && (
            <>
              <button type="button" onClick={onSignIn} className={navButton}>
                Sign in
              </button>
              <button
                type="button"
                onClick={onSignUp}
                className="rounded-lg bg-brand-yellow px-3 py-2 text-sm font-semibold text-brand-navy shadow-sm transition-colors hover:bg-brand-yellow/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-yellow"
              >
                <span className="hidden sm:inline">Create account</span>
                <span className="sm:hidden">Sign up</span>
              </button>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
