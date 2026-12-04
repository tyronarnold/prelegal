import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LoginForm } from "./LoginForm";

describe("LoginForm", () => {
  const html = renderToStaticMarkup(<LoginForm />);

  it("asks for an email address and a password", () => {
    expect(html).toContain(">Email<");
    expect(html).toContain('type="email"');
    expect(html).toContain(">Password<");
    expect(html).toContain('type="password"');
  });

  it("has a submit button to sign in", () => {
    expect(html).toMatch(/<button[^>]*type="submit"[^>]*>Sign in<\/button>/);
  });

  it("explains that this is a demo sign in", () => {
    expect(html).toMatch(/any email address and password will work/i);
  });

  it("shows no error before the form is submitted", () => {
    expect(html).not.toContain('role="alert"');
  });
});
