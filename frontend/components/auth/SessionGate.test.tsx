import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { gateAction, SessionGate } from "./SessionGate";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn() }) }));

const user = { email: "someone@example.com" };

describe("gateAction", () => {
  it("waits while the session is not yet known", () => {
    expect(gateAction(undefined, "signed-in")).toBe("wait");
    expect(gateAction(undefined, "signed-out")).toBe("wait");
  });

  it("lets signed-in users into signed-in pages and redirects everyone else", () => {
    expect(gateAction(user, "signed-in")).toBe("render");
    expect(gateAction(null, "signed-in")).toBe("redirect");
  });

  it("lets signed-out users into signed-out pages and redirects everyone else", () => {
    expect(gateAction(null, "signed-out")).toBe("render");
    expect(gateAction(user, "signed-out")).toBe("redirect");
  });
});

describe("SessionGate", () => {
  it("leaves its content out of the prerendered HTML, before the session is known", () => {
    const html = renderToStaticMarkup(
      <SessionGate requires="signed-in" redirectTo="/login/">
        <p>secret content</p>
      </SessionGate>,
    );

    expect(html).not.toContain("secret content");
    expect(html).toContain('aria-busy="true"');
  });
});
