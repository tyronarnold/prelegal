// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeBackend, type FakeBackend } from "@/test/fakeBackend";
import { AuthProvider, useAuth } from "./AuthContext";
import { AuthModal } from "./AuthModal";

let backend: FakeBackend;

beforeEach(() => {
  backend = fakeBackend({ users: { "someone@example.com": "correct horse" } });
  vi.stubGlobal("fetch", backend.fetch);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function WhoIsSignedIn() {
  const { user } = useAuth();
  return <p data-testid="who">{user === undefined ? "unknown" : (user?.email ?? "nobody")}</p>;
}

async function renderModal(props: Partial<Parameters<typeof AuthModal>[0]> = {}) {
  const onClose = vi.fn();
  const onSignedIn = vi.fn();
  render(
    <AuthProvider>
      <WhoIsSignedIn />
      <AuthModal open onClose={onClose} onSignedIn={onSignedIn} {...props} />
    </AuthProvider>,
  );
  await waitFor(() => expect(screen.getByTestId("who").textContent).toBe("nobody"));
  return { onClose, onSignedIn };
}

function fillIn(email: string, password: string) {
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: email } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: password } });
}

describe("AuthModal", () => {
  it("opens on the Sign in tab, with the reason it was opened", async () => {
    await renderModal({ reason: "Sign in to save your document." });

    expect(screen.getByRole("dialog", { name: "Welcome to Prelegal" })).toBeTruthy();
    expect(screen.getByText("Sign in to save your document.")).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Sign in" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByLabelText("Password").getAttribute("autocomplete")).toBe("current-password");
  });

  it("signs in and reports it", async () => {
    const { onSignedIn, onClose } = await renderModal();

    fillIn("someone@example.com", "correct horse");
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

    await waitFor(() => expect(onSignedIn).toHaveBeenCalledTimes(1));
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByTestId("who").textContent).toBe("someone@example.com");
  });

  it("shows the backend's reason when signing in fails", async () => {
    const { onSignedIn } = await renderModal();

    fillIn("someone@example.com", "wrong password");
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

    expect((await screen.findByRole("alert")).textContent).toBe("Incorrect email or password.");
    expect(onSignedIn).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Sign in" }).hasAttribute("disabled")).toBe(false);
  });

  it("checks the details before sending them", async () => {
    await renderModal({ initialMode: "signup" });

    fillIn("new@example.com", "short");
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));

    expect(screen.getByRole("alert").textContent).toBe("Use a password of at least 8 characters.");
    expect(backend.requests.filter((request) => request.path === "/api/auth/signup")).toEqual([]);
  });

  it("creates an account from the Create account tab, with the draft disclaimer", async () => {
    const { onSignedIn } = await renderModal();

    fireEvent.click(screen.getByRole("tab", { name: "Create account" }));
    expect(screen.getByText(/drafts for review, not legal advice/)).toBeTruthy();
    expect(screen.getByLabelText("Password").getAttribute("autocomplete")).toBe("new-password");

    fillIn("new@example.com", "a long password");
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));

    await waitFor(() => expect(onSignedIn).toHaveBeenCalled());
    expect(screen.getByTestId("who").textContent).toBe("new@example.com");
  });

  it("explains when an account already exists", async () => {
    await renderModal({ initialMode: "signup" });

    fillIn("someone@example.com", "a long password");
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));

    expect((await screen.findByRole("alert")).textContent).toMatch(/already exists/);
  });

  it("clears the error when switching tabs", async () => {
    await renderModal();
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(screen.getByRole("alert")).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: "Create account" }));

    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("closes on Escape without signing in", async () => {
    const { onClose, onSignedIn } = await renderModal();

    act(() => {
      fireEvent.keyDown(document, { key: "Escape" });
    });

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onSignedIn).not.toHaveBeenCalled();
  });
});

describe("AuthProvider", () => {
  it("knows who is signed in when the page loads", async () => {
    backend = fakeBackend({ signedIn: "someone@example.com" });
    vi.stubGlobal("fetch", backend.fetch);

    render(
      <AuthProvider>
        <WhoIsSignedIn />
      </AuthProvider>,
    );

    expect(screen.getByTestId("who").textContent).toBe("unknown");
    await waitFor(() => expect(screen.getByTestId("who").textContent).toBe("someone@example.com"));
  });

  it("treats an unreachable backend as signed out", async () => {
    vi.stubGlobal("fetch", async () => {
      throw new TypeError("offline");
    });

    render(
      <AuthProvider>
        <WhoIsSignedIn />
      </AuthProvider>,
    );

    await waitFor(() => expect(screen.getByTestId("who").textContent).toBe("nobody"));
  });

  it("signs out on the server and on the page", async () => {
    backend = fakeBackend({ signedIn: "someone@example.com" });
    vi.stubGlobal("fetch", backend.fetch);
    function SignOut() {
      const { signOut } = useAuth();
      return (
        <button type="button" onClick={() => void signOut()}>
          Sign out
        </button>
      );
    }
    render(
      <AuthProvider>
        <WhoIsSignedIn />
        <SignOut />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByTestId("who").textContent).toBe("someone@example.com"));

    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));

    await waitFor(() => expect(screen.getByTestId("who").textContent).toBe("nobody"));
    expect(backend.signedIn).toBeNull();
  });

  it("must wrap anything that uses useAuth", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => render(<WhoIsSignedIn />)).toThrow("useAuth must be used inside AuthProvider.");
  });
});
