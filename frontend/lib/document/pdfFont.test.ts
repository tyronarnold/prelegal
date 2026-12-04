import { describe, expect, it } from "vitest";
import { loadPdfFontCoverage } from "./load";
import { toRanges, unsupportedCharacters } from "./pdfFont";

const coverage = loadPdfFontCoverage();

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
    expect(unsupportedCharacters(["Łódź Sp. z o.o. – “Smart” ‘quotes’ € Ελλάδα Иванов…"], coverage)).toEqual([]);
  });

  it("lists characters the PDF font cannot show, once each, in the order typed", () => {
    expect(unsupportedCharacters(["北京 Acme 😀 → 北"], coverage)).toEqual(["北", "京", "😀", "→"]);
  });

  it("reports a multi-code-point emoji as one character", () => {
    expect(unsupportedCharacters(["Team 👩‍💻"], coverage)).toEqual(["👩‍💻"]);
  });

  it("checks every answer and ignores whitespace", () => {
    expect(unsupportedCharacters(["Tab\there\nand newline", "株", "", "😀"], coverage)).toEqual(["株", "😀"]);
  });
});
