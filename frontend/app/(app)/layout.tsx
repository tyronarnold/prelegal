import { SessionGate } from "@/components/auth/SessionGate";
import { AppHeader } from "@/components/layout/AppHeader";
import { LOGIN_PATH } from "@/lib/auth/routes";

/** The signed-in part of the app; anyone signed out is sent to the login page. */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <SessionGate requires="signed-in" redirectTo={LOGIN_PATH}>
      <AppHeader />
      {children}
    </SessionGate>
  );
}
