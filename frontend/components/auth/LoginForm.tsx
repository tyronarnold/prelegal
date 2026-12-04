"use client";

import { useState, type SubmitEvent } from "react";
import { sessionStore } from "@/lib/auth/useSession";

const inputClass =
  "w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-zinc-900 shadow-sm " +
  "focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/30 focus:outline-none";

/** The sign-in form. Signing in updates the session, and the login page's gate moves on. */
export function LoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(sessionStore.signIn(email, password));
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="w-full max-w-sm space-y-5 rounded-lg border-t-4 border-brand-yellow bg-white p-8 shadow-md"
    >
      <div className="space-y-1">
        <p className="text-sm font-semibold tracking-wide text-brand-blue uppercase">Prelegal</p>
        <h1 className="text-2xl font-bold text-brand-navy">Sign in</h1>
        <p className="text-sm text-brand-gray">
          Demo sign in: any email address and password will work.
        </p>
      </div>

      <label className="block space-y-1">
        <span className="text-sm font-medium text-zinc-700">Email</span>
        <input
          type="email"
          name="email"
          autoComplete="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          className={inputClass}
        />
      </label>

      <label className="block space-y-1">
        <span className="text-sm font-medium text-zinc-700">Password</span>
        <input
          type="password"
          name="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          className={inputClass}
        />
      </label>

      <div aria-live="polite">
        {error && (
          <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-800">
            {error}
          </p>
        )}
      </div>

      <button
        type="submit"
        className="w-full rounded-md bg-brand-purple px-4 py-2 font-medium text-white shadow-sm hover:bg-brand-purple/90"
      >
        Sign in
      </button>
    </form>
  );
}
