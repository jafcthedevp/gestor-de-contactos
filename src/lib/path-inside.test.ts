import path from "node:path";
import { describe, expect, it } from "vitest";
import { isInsideDirectory } from "./path-inside";

const project = path.resolve("proyecto");
const inProject = (...parts: string[]) => path.join(project, ...parts);

describe("isInsideDirectory", () => {
  it.each([
    [inProject("public"), inProject("public")],
    [inProject("public"), inProject("public", "fotos")],
    [inProject("public"), inProject("storage", "..", "public", "fotos")],
  ])("%s contiene a %s", (parent, child) => {
    expect(isInsideDirectory(parent, child)).toBe(true);
  });

  it.each([
    [inProject("public"), inProject("storage", "photos")],
    [inProject("public"), inProject("public-fotos")],
    [inProject("public"), project],
  ])("%s no contiene a %s", (parent, child) => {
    expect(isInsideDirectory(parent, child)).toBe(false);
  });
});
