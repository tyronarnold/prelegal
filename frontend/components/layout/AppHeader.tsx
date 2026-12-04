"use client";

import { sessionStore, useSession } from "@/lib/auth/useSession";

/** The header bar: the Prelegal name, who is signed in, and a way to sign out. */
export function AppHeaderView({ email, onSignOut }: { email: string; onSignOut: () => void }) {
  return (
    <header className="bg-brand-navy text-white shadow">
      <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <p className="text-lg font-bold tracking-tight">
          Pre<span className="text-brand-yellow">legal</span>
        </p>
        <div className="flex items-center gap-4">
          <span className="truncate text-sm text-zinc-300">{email}</span>
          <button
            type="button"
            onClick={onSignOut}
            className="rounded-md bg-brand-blue px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-blue/90"
          >
            Sign out
          </button>
        </div>
      </div>
    </header>
  );
}

/** The header for the signed-in user. Signing out sends them back to the login page. */
export function AppHeader() {
  const user = useSession();
  return <AppHeaderView email={user?.email ?? ""} onSignOut={sessionStore.signOut} />;
}
