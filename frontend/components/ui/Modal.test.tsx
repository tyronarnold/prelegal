// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Modal } from "./Modal";

afterEach(cleanup);

function renderModal(open = true) {
  const onClose = vi.fn();
  const view = render(
    <>
      <button type="button">Outside</button>
      <Modal open={open} onClose={onClose} title="A dialog" description="What it is for.">
        <input aria-label="First field" />
        <button type="button">Last button</button>
      </Modal>
    </>,
  );
  return { onClose, ...view };
}

describe("Modal", () => {
  it("renders nothing while closed", () => {
    renderModal(false);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("is a labelled, described modal dialog", () => {
    renderModal();
    const dialog = screen.getByRole("dialog", { name: "A dialog" });
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    expect(dialog.getAttribute("aria-describedby")).toBeTruthy();
    expect(screen.getByText("What it is for.").id).toBe(dialog.getAttribute("aria-describedby"));
  });

  it("closes on Escape", () => {
    const { onClose } = renderModal();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("ignores other keys", () => {
    const { onClose } = renderModal();
    fireEvent.keyDown(document, { key: "Enter" });
    expect(onClose).not.toHaveBeenCalled();
  });

  it("stops listening for Escape once closed", () => {
    const { onClose, rerender } = renderModal();
    rerender(<Modal open={false} onClose={onClose} title="A dialog">x</Modal>);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).not.toHaveBeenCalled();
  });

  it("closes from its close button and from a click on the backdrop, but not inside", () => {
    const { onClose } = renderModal();
    fireEvent.mouseDown(screen.getByRole("dialog"));
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    fireEvent.mouseDown(screen.getByTestId("modal-backdrop"));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("focuses its first field when it opens, and keeps Tab inside", () => {
    renderModal();
    const first = screen.getByRole("textbox", { name: "First field" });
    expect(document.activeElement).toBe(first);

    const last = screen.getByRole("button", { name: "Last button" });
    last.focus();
    fireEvent.keyDown(last, { key: "Tab" });
    // Wraps to the first control in the dialog: the close button.
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Close" }));
  });

  it("gives focus back to where it was when it closes", () => {
    const onClose = vi.fn();
    const { rerender } = render(<button type="button">Opener</button>);
    const opener = screen.getByRole("button", { name: "Opener" });
    opener.focus();

    const tree = (open: boolean) => (
      <>
        <button type="button">Opener</button>
        <Modal open={open} onClose={onClose} title="A dialog">
          <input aria-label="Field" />
        </Modal>
      </>
    );
    rerender(tree(true));
    expect(document.activeElement).toBe(screen.getByRole("textbox"));
    rerender(tree(false));
    expect(document.activeElement).toBe(opener);
  });
});
