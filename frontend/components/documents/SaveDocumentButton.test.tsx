import type { ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SaveDocumentButton } from "./SaveDocumentButton";

function render(props: Partial<ComponentProps<typeof SaveDocumentButton>>) {
  return renderToStaticMarkup(
    <SaveDocumentButton
      signedIn
      isSaved={false}
      hasChanges
      saving={false}
      onSave={() => {}}
      onSignIn={() => {}}
      {...props}
    />,
  );
}

const label = (html: string) => html.replace(/<[^>]+>/g, "");
const disabled = (html: string) => /<button[^>]*\sdisabled=""/.test(html);

describe("SaveDocumentButton", () => {
  it("asks signed-out users to sign in to save", () => {
    const html = render({ signedIn: false });
    expect(label(html)).toBe("Sign in to save");
    expect(disabled(html)).toBe(false);
  });

  it("offers Save for a document never saved", () => {
    expect(label(render({}))).toBe("Save");
  });

  it("offers Save changes once saved and changed again", () => {
    expect(label(render({ isSaved: true, hasChanges: true }))).toBe("Save changes");
  });

  it("shows Saved, disabled, when there is nothing new to save", () => {
    const html = render({ isSaved: true, hasChanges: false });
    expect(label(html)).toBe("Saved");
    expect(disabled(html)).toBe(true);
  });

  it("shows Saving… while saving", () => {
    const html = render({ saving: true });
    expect(label(html)).toBe("Saving…");
    expect(disabled(html)).toBe(true);
  });
});
