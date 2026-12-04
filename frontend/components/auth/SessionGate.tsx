"use client";

import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import type { SessionUser } from "@/lib/auth/session";
import { useSession } from "@/lib/auth/useSession";

export type GateRequirement = "signed-in" | "signed-out";
export type GateAction = "wait" | "render" | "redirect";

/** What a gate does for the current session: show its content, wait, or send the user away. */
export function gateAction(
  user: SessionUser | null | undefined,
  requires: GateRequirement,
): GateAction {
  if (user === undefined) return "wait";
  const signedIn = user !== null;
  return signedIn === (requires === "signed-in") ? "render" : "redirect";
}

/** Shows its children only to users with the required session, redirecting everyone else. */
export function SessionGate({
  requires,
  redirectTo,
  children,
}: {
  requires: GateRequirement;
  /** Where to send users without the required session. */
  redirectTo: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const action = gateAction(useSession(), requires);

  useEffect(() => {
    if (action === "redirect") router.replace(redirectTo);
  }, [action, redirectTo, router]);

  if (action !== "render") return <div className="flex-1" aria-busy="true" />;
  return children;
}
