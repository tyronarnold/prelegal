import { SessionGate } from "@/components/auth/SessionGate";
import { HOME_PATH } from "@/lib/auth/routes";

/** Pages for signed-out users; anyone already signed in is sent into the app. */
export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <SessionGate requires="signed-out" redirectTo={HOME_PATH}>
      <main className="flex flex-1 items-center justify-center bg-brand-navy/5 px-4 py-12">
        {children}
      </main>
    </SessionGate>
  );
}
