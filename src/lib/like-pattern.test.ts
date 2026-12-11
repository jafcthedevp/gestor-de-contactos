import { describe, expect, it } from "vitest";
import { escapeLikePattern } from "./like-pattern";

describe("escapeLikePattern", () => {
  it("escapa %, _ y la barra invertida", () => {
    expect(escapeLikePattern("50%_a\\b")).toBe("50\\%\\_a\\\\b");
  });

  it("deja igual el texto sin comodines", () => {
    expect(escapeLikePattern("ana@empresa.pe")).toBe("ana@empresa.pe");
  });
});
