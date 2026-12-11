"use client";

import { useEffect, useRef, type RefObject } from "react";

/**
 * docs/architecture.md §4: tras un envío con errores, foco al primer campo marcado. Se vuelve a
 * ejecutar en cada envío (`submission`), no al cargar la página.
 */
export function useFocusFirstError(submission: number, hasErrors: boolean): RefObject<HTMLDivElement | null> {
  const containerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (submission === 0 || !hasErrors) return;
    containerRef.current?.querySelector<HTMLElement>("[aria-invalid='true']")?.focus();
  }, [submission, hasErrors]);
  return containerRef;
}
