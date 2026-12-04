import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AppHeaderView } from "./AppHeader";

describe("AppHeaderView", () => {
  const html = renderToStaticMarkup(
    <AppHeaderView email="someone@example.com" onSignOut={() => {}} />,
  );

  it("shows who is signed in", () => {
    expect(html).toContain("someone@example.com");
  });

  it("offers a way to sign out", () => {
    expect(html).toMatch(/<button[^>]*>Sign out<\/button>/);
  });

  it("escapes the email instead of rendering it as HTML", () => {
    const unsafe = renderToStaticMarkup(
      <AppHeaderView email={'<img src=x onerror="alert(1)">'} onSignOut={() => {}} />,
    );
    expect(unsafe).not.toContain("<img");
  });
});
