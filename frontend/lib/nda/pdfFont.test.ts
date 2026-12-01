import { describe, expect, it } from "vitest";
import { defaultFormData } from "./fill";
import { loadNdaTemplates, loadPdfFontCoverage } from "./load";
import { toRanges, unsupportedCharacters } from "./pdfFont";
import type { NdaFormData } from "./types";

const coverage = loadPdfFontCoverage();
const blankForm = defaultFormData(loadNdaTemplates());

function withCompany(company: string): NdaFormData {
  return { ...blankForm, parties: [{ ...blankForm.parties[0], company }, blankForm.parties[1]] };
}

describe("toRanges", () => {
  it("groups consecutive code points, ignoring order and repeats", () => {
    expect(toRanges([97, 65, 66, 67, 66])).toEqual([
      [65, 67],
      [97, 97],
    ]);
    expect(toRanges([])).toEqual([]);
  });
});

describe("unsupportedCharacters", () => {
  it("accepts Latin, Greek and Cyrillic text and typographic punctuation", () => {
    expect(unsupportedCharacters(withCompany("Łódź Sp. z o.o. – “Smart” ‘quotes’ € Ελλάδα Иванов…"), coverage)).toEqual([]);
  });

  it("lists characters the PDF font cannot show, once each, in the order typed", () => {
    expect(unsupportedCharacters(withCompany("北京 Acme 😀 → 北"), coverage)).toEqual(["北", "京", "😀", "→"]);
  });

  it("reports a multi-code-point emoji as one character", () => {
    expect(unsupportedCharacters(withCompany("Team 👩‍💻"), coverage)).toEqual(["👩‍💻"]);
  });

  it("checks every free-text answer and ignores whitespace", () => {
    const data: NdaFormData = {
      ...blankForm,
      purpose: "Tab\there\nand newline",
      modifications: "株",
      parties: [blankForm.parties[0], { ...blankForm.parties[1], noticeAddress: "😀" }],
    };
    expect(unsupportedCharacters(data, coverage)).toEqual(["株", "😀"]);
  });
});
