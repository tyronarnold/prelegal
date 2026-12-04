// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AuthUser } from "@/lib/auth/api";
import { AppHeader } from "./AppHeader";

afterEach(cleanup);

function renderHeader(user: AuthUser | null | undefined) {
  const handlers = {
    onNewDocument: vi.fn(),
    onOpenDocuments: vi.fn(),
    onSignIn: vi.fn(),
    onSignUp: vi.fn(),
    onSignOut: vi.fn(),
  };
  render(<AppHeader user={user} {...handlers} />);
  return handlers;
}

describe("AppHeader", () => {
  it("always offers a new document", () => {
    const { onNewDocument } = renderHeader(undefined);
    fireEvent.click(screen.getByRole("button", { name: /New document/ }));
    expect(onNewDocument).toHaveBeenCalled();
  });

  it("shows no account controls until it is known who is signed in", () => {
    renderHeader(undefined);
    expect(screen.queryByRole("button", { name: "Sign in" })).toBeNull();
    expect(screen.queryByRole("button", { name: /someone/ })).toBeNull();
  });

  it("offers signing in and creating an account to signed-out visitors", () => {
    const { onSignIn, onSignUp } = renderHeader(null);

    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    fireEvent.click(screen.getByRole("button", { name: /Create account/ }));

    expect(onSignIn).toHaveBeenCalled();
    expect(onSignUp).toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: /My documents/ })).toBeNull();
  });

  it("shows the signed-in user's menu instead", () => {
    renderHeader({ email: "someone@example.com" });
    expect(screen.queryByRole("button", { name: "Sign in" })).toBeNull();
    expect(screen.getByRole("button", { name: /someone@example.com/ }).getAttribute("aria-expanded")).toBe("false");
  });

  it("escapes the email instead of rendering it as HTML", () => {
    renderHeader({ email: '<img src=x onerror="alert(1)">' });
    expect(document.querySelector("img")).toBeNull();
  });
});

describe("UserMenu", () => {
  function openMenu() {
    const handlers = renderHeader({ email: "someone@example.com" });
    fireEvent.click(screen.getByRole("button", { name: /someone@example.com/ }));
    return handlers;
  }

  const panel = () => {
    const id = screen.getByRole("button", { name: /someone@example.com/ }).getAttribute("aria-controls");
    return id ? document.getElementById(id) : null;
  };

  it("is closed until its button is pressed", () => {
    renderHeader({ email: "someone@example.com" });
    expect(panel()).toBeNull();
    expect(screen.queryByRole("button", { name: "My documents" })).toBeNull();
  });

  it("shows who is signed in, My documents and Sign out", () => {
    openMenu();
    expect(screen.getByRole("button", { name: /someone@example.com/ }).getAttribute("aria-expanded")).toBe("true");
    expect(panel()?.textContent).toContain("Signed in as");
    expect(panel()?.textContent).toContain("someone@example.com");
    expect([...(panel()?.querySelectorAll("button") ?? [])].map((item) => item.textContent)).toEqual([
      "My documents",
      "Sign out",
    ]);
  });

  it("opens My documents and closes", () => {
    const { onOpenDocuments } = openMenu();
    fireEvent.click(screen.getByRole("button", { name: "My documents" }));
    expect(onOpenDocuments).toHaveBeenCalled();
    expect(panel()).toBeNull();
  });

  it("signs out", () => {
    const { onSignOut } = openMenu();
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    expect(onSignOut).toHaveBeenCalled();
  });

  it("closes on Escape, returning focus to its button", () => {
    openMenu();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(panel()).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: /someone@example.com/ }));
  });

  it("closes on a click outside it", () => {
    openMenu();
    fireEvent.pointerDown(document.body);
    expect(panel()).toBeNull();
  });
});
