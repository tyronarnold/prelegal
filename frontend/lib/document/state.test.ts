import { describe, expect, it } from "vitest";
import { NDA_ID } from "./library";
import { loadLibrary } from "./load";
import { buildDocument, documentFileName, initialState, userText, type ChatState } from "./state";

const library = loadLibrary();

function stateFor(documentId: string | null): ChatState {
  return { ...initialState(library), documentId };
}

describe("the document library", () => {
  it("has every catalog document except the NDA Cover Page, the NDA first", () => {
    expect(library.catalog).toHaveLength(11);
    expect(library.catalog[0]).toMatchObject({ id: NDA_ID, name: "Mutual Non-Disclosure Agreement" });
    expect(Object.keys(library.others)).toHaveLength(10);
    expect(library.attribution.license).toBe("CC BY 4.0");
  });
});

describe("buildDocument", () => {
  it("has nothing to show until a document is chosen", () => {
    expect(buildDocument(library, stateFor(null), "2026-12-04")).toBeNull();
  });

  it("builds the Mutual NDA from its own Cover Page", () => {
    const doc = buildDocument(library, stateFor(NDA_ID), "2026-12-04");
    expect(doc?.title).toBe("Mutual Non-Disclosure Agreement");
    expect(doc?.sections.map((s) => s.heading)).toContain("MNDA Term");
  });

  it("builds any other document from its Key Terms", () => {
    const doc = buildDocument(library, stateFor("sla"), "2026-12-04");
    expect(doc?.title).toBe("Service Level Agreement");
    expect(doc?.sections.map((s) => s.heading)).toContain("Target Uptime");
  });

  it("shows nothing for an unknown document", () => {
    expect(buildDocument(library, stateFor("lease"), "2026-12-04")).toBeNull();
  });
});

describe("documentFileName", () => {
  it("names the file after the document and the companies", () => {
    const state = stateFor("csa");
    state.terms.parties[0].company = "Acme Inc.";
    expect(documentFileName(library, state)).toBe("Cloud-Service-Agreement-Acme-Inc.pdf");
    expect(documentFileName(library, stateFor(NDA_ID))).toBe("Mutual-NDA.pdf");
  });
});

describe("userText", () => {
  it("collects what the user typed into the chosen document", () => {
    const state = stateFor("csa");
    state.terms.values = { governingLaw: "Delaware" };
    state.terms.parties[1].name = "Ada";
    expect(userText(state)).toEqual(expect.arrayContaining(["Delaware", "Ada"]));
    expect(userText(stateFor(null))).toEqual([]);
    expect(userText(stateFor(NDA_ID))).toContain(initialState(library).nda.purpose);
  });
});
