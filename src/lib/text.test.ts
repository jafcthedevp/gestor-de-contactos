import { describe, expect, it } from "vitest";
import { collapseWhitespace, foldForSearch, stripDigitSeparators } from "./text";

describe("text", () => {
  it("collapseWhitespace recorta y deja un solo espacio (también tabs y saltos de línea)", () => {
    expect(collapseWhitespace("  Ana \t María\n ")).toBe("Ana María");
  });

  it("stripDigitSeparators quita espacios y guiones", () => {
    expect(stripDigitSeparators(" 987-654 321 ")).toBe("987654321");
  });

  it("foldForSearch quita tildes y diéresis, y la ñ queda como n", () => {
    expect(foldForSearch("  ÁÉÍÓÚ  Üü Ññ ")).toBe("aeiou uu nn");
  });
});
