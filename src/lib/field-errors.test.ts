import { describe, expect, it } from "vitest";
import { z } from "zod";
import { FORM_ERROR_KEY, fieldErrorsFromZod } from "./field-errors";

describe("fieldErrorsFromZod", () => {
  it("indexa por la ruta completa, incluida la posición en listas", () => {
    const schema = z.object({ name: z.string().min(2), tags: z.array(z.object({ value: z.string().min(1) })) });
    const result = schema.safeParse({ name: "a", tags: [{ value: "ok" }, { value: "" }] });

    expect(result.success).toBe(false);
    const errors = result.success ? {} : fieldErrorsFromZod(result.error);
    expect(Object.keys(errors).sort()).toEqual(["name", "tags.1.value"]);
  });

  it("los errores sin campo van a la clave del formulario", () => {
    const result = z.string().safeParse(1);
    const errors = result.success ? {} : fieldErrorsFromZod(result.error);
    expect(Object.keys(errors)).toEqual([FORM_ERROR_KEY]);
  });
});
