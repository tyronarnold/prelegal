import type { ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ChatView } from "./ChatPanel";

function render(props: Partial<ComponentProps<typeof ChatView>> = {}) {
  return renderToStaticMarkup(
    <ChatView
      greeting="Hi! Who are the parties?"
      messages={[]}
      input=""
      pending={false}
      error={null}
      onInputChange={() => {}}
      onSubmit={() => {}}
      {...props}
    />,
  );
}

/** Whether the Send button is disabled. */
const sendDisabled = (html: string) =>
  /<button type="submit"[^>]*\sdisabled=""[^>]*>Send<\/button>/.test(html);

describe("ChatView", () => {
  it("opens with the assistant's greeting and a message box", () => {
    const html = render();

    expect(html).toContain("Hi! Who are the parties?");
    expect(html).toContain("<textarea");
    expect(html).not.toContain('role="status"');
    expect(html).not.toContain('role="alert"');
  });

  it("shows the conversation in order, labelled by who said it", () => {
    const html = render({
      messages: [
        { role: "user", content: "Acme and Beta" },
        { role: "assistant", content: "Great, what is it for?" },
      ],
    });

    expect(html.indexOf("You: </span>Acme and Beta")).toBeGreaterThan(-1);
    expect(html.indexOf("Assistant: </span>Great, what is it for?")).toBeGreaterThan(
      html.indexOf("Acme and Beta"),
    );
  });

  it("disables Send until there is something to send", () => {
    expect(sendDisabled(render({ input: "" }))).toBe(true);
    expect(sendDisabled(render({ input: "   " }))).toBe(true);
    expect(sendDisabled(render({ input: "Acme and Beta" }))).toBe(false);
  });

  it("shows that the assistant is typing and disables Send while waiting", () => {
    const html = render({ input: "More details", pending: true });

    expect(html).toContain('aria-label="The assistant is typing"');
    expect(sendDisabled(html)).toBe(true);
  });

  it("explains a failed send and that the message can be sent again", () => {
    const html = render({ error: "The assistant could not reply. Please try again.", input: "Acme" });

    expect(html).toMatch(/role="alert"[^>]*>The assistant could not reply.*send it again/);
    expect(html).toContain(">Acme</textarea>");
    expect(sendDisabled(html)).toBe(false);
  });

  it("limits messages to the length the backend accepts", () => {
    expect(render()).toContain('maxLength="4000"');
  });

  it("escapes messages instead of rendering them as HTML", () => {
    const html = render({ messages: [{ role: "user", content: '<img src=x onerror="alert(1)">' }] });

    expect(html).not.toContain("<img");
  });
});
