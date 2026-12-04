"use client";

import { useId, useState, type SubmitEvent } from "react";
import { Modal } from "@/components/ui/Modal";
import { errorBox, inputClass, primaryButton } from "@/components/ui/styles";
import { errorText } from "@/lib/api/http";
import { MIN_PASSWORD_LENGTH, validateCredentials, type AuthMode } from "@/lib/auth/api";
import { DRAFT_DISCLAIMER } from "@/lib/document/disclaimer";
import { useAuth } from "./AuthContext";

const COPY: Record<AuthMode, { tab: string; title: string; submit: string; pending: string }> = {
  signin: { tab: "Sign in", title: "Welcome back", submit: "Sign in", pending: "Signing in…" },
  signup: { tab: "Create account", title: "Create your account", submit: "Create account", pending: "Creating account…" },
};

/** The sign-in and sign-up form, with a tab for each. Calls `onDone` once the user is signed in. */
export function AuthForm({ initialMode = "signin", onDone }: { initialMode?: AuthMode; onDone: () => void }) {
  const { authenticate } = useAuth();
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const id = useId();

  function switchTo(next: AuthMode) {
    setMode(next);
    setError(null);
  }

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const problem = validateCredentials(mode, email, password);
    if (problem) {
      setError(problem);
      return;
    }
    setPending(true);
    setError(null);
    try {
      await authenticate(mode, email, password);
      onDone();
    } catch (failure) {
      setError(errorText(failure));
      setPending(false);
    }
  }

  const copy = COPY[mode];
  return (
    <div className="space-y-5">
      <div role="tablist" aria-label="Sign in or create an account" className="grid grid-cols-2 rounded-lg bg-zinc-100 p-1">
        {(["signin", "signup"] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            role="tab"
            id={`${id}-${tab}`}
            aria-selected={mode === tab}
            aria-controls={`${id}-panel`}
            onClick={() => switchTo(tab)}
            className={
              "rounded-md px-3 py-1.5 text-sm font-semibold transition-colors " +
              (mode === tab ? "bg-white text-brand-navy shadow-sm" : "text-zinc-500 hover:text-zinc-800")
            }
          >
            {COPY[tab].tab}
          </button>
        ))}
      </div>

      <form
        id={`${id}-panel`}
        role="tabpanel"
        aria-labelledby={`${id}-${mode}`}
        onSubmit={handleSubmit}
        noValidate
        className="space-y-4"
      >
        <label className="block space-y-1.5">
          <span className="text-sm font-medium text-zinc-700">Email</span>
          <input
            type="email"
            name="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className={inputClass}
            placeholder="you@company.com"
          />
        </label>

        <div className="space-y-1.5">
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-zinc-700">Password</span>
            <input
              type="password"
              name="password"
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              required
              minLength={mode === "signup" ? MIN_PASSWORD_LENGTH : undefined}
              aria-describedby={mode === "signup" ? `${id}-password-hint` : undefined}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className={inputClass}
            />
          </label>
          {mode === "signup" && (
            <p id={`${id}-password-hint`} className="text-xs text-zinc-500">
              At least {MIN_PASSWORD_LENGTH} characters.
            </p>
          )}
        </div>

        <div aria-live="polite">
          {error && (
            <p role="alert" className={errorBox}>
              {error}
            </p>
          )}
        </div>

        <button type="submit" disabled={pending} className={`${primaryButton} w-full py-2.5`}>
          {pending ? copy.pending : copy.submit}
        </button>

        {mode === "signup" && (
          <p className="text-xs leading-relaxed text-zinc-500">{DRAFT_DISCLAIMER}</p>
        )}
      </form>
    </div>
  );
}

/** The sign-in and sign-up dialog. */
export function AuthModal({
  open,
  onClose,
  onSignedIn = onClose,
  initialMode = "signin",
  reason,
}: {
  open: boolean;
  /** Closes the dialog without signing in. */
  onClose: () => void;
  /** Called once the user has signed in or signed up (by default, `onClose`). */
  onSignedIn?: () => void;
  initialMode?: AuthMode;
  /** Why the user is being asked to sign in, e.g. to save their document. */
  reason?: string;
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Welcome to Prelegal"
      description={reason ?? "Sign in to save your documents and come back to them any time."}
    >
      {/* The form mounts afresh each time the dialog opens, so it starts empty. */}
      <AuthForm initialMode={initialMode} onDone={onSignedIn} />
    </Modal>
  );
}
