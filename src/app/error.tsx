"use client";

import { Button } from "@/components/ui/button";

/**
 * Error inesperado (docs/architecture.md §3). En producción Next no envía al navegador el mensaje
 * de un error del servidor, solo un `digest`: se muestra como referencia para buscarlo en el log.
 */
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  const digest =
    error instanceof Error && "digest" in error && typeof error.digest === "string" ? error.digest : null;

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 px-4 py-16 text-center">
      <h1 className="text-xl font-semibold">Ocurrió un error</h1>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        No pudimos completar la operación. Inténtalo de nuevo en unos segundos.
        {digest === null ? null : <span className="block">Referencia: {digest}</span>}
      </p>
      <Button onClick={() => retry()}>Reintentar</Button>
    </main>
  );
}
