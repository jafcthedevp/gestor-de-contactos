import type { z } from "zod";

/**
 * R7 / R16: en una lista no se repiten valores ya normalizados. El error se marca en la
 * repetición (no en la primera aparición), que es la fila que el usuario debe corregir.
 */
export function reportDuplicates(
  values: readonly string[],
  ctx: z.RefinementCtx,
  pathOf: (index: number) => PropertyKey[],
  message: string,
): void {
  const seen = new Set<string>();
  values.forEach((value, index) => {
    if (seen.has(value)) ctx.addIssue({ code: "custom", message, path: pathOf(index) });
    seen.add(value);
  });
}
