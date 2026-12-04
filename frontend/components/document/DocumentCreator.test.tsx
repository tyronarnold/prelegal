import type { ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { loadLibrary, loadPdfFontCoverage } from "@/lib/document/load";
import { initialState } from "@/lib/document/state";
import { DocumentCreator } from "./DocumentCreator";

const library = loadLibrary();

function render(props: Partial<ComponentProps<typeof DocumentCreator>> = {}) {
  return renderToStaticMarkup(
    <DocumentCreator
      library={library}
      fontCoverage={loadPdfFontCoverage()}
      state={initialState(library)}
      initialMessages={[]}
      chatKey={0}
      onTurn={() => {}}
      {...props}
    />,
  );
}

describe("DocumentCreator", () => {
  const html = render();

  it("starts by asking which document the user needs, in the chat", () => {
    expect(html).toContain("Which legal document do you need?");
    expect(html).toContain('aria-label="Chat with the assistant"');
    expect(html).not.toContain("<fieldset");
  });

  it("lists the available documents until one is chosen", () => {
    expect(html).toContain("Documents I can draft");
    expect(html).toContain("Mutual Non-Disclosure Agreement");
    expect(html).toContain("Cloud Service Agreement");
    expect(html).toContain("AI Addendum");
    expect(html).not.toContain("Mutual Non-Disclosure Agreement Cover Page");
    expect(html).not.toContain("Download PDF");
  });

  describe("once a document is chosen", () => {
    const chosen = render({
      state: { ...initialState(library), documentId: "pilot" },
      initialMessages: [{ role: "user", content: "A pilot agreement, please." }],
      actions: <button type="button">Extra action</button>,
    });

    it("shows the document, its toolbar actions and Download PDF", () => {
      expect(chosen).not.toContain("Documents I can draft");
      expect(chosen).toContain("Pilot Agreement");
      expect(chosen).toContain("Extra action");
      expect(chosen).toContain("Download PDF");
    });

    it("warns that the document is a draft for legal review", () => {
      expect(chosen).toMatch(/role="note"[^>]*>.*Draft for legal review\./);
      expect(chosen).toContain("not legal advice");
    });

    it("continues the conversation it was given", () => {
      expect(chosen).toContain("A pilot agreement, please.");
    });
  });
});
