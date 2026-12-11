import { Suspense } from "react";
import { LogoutButton } from "@/features/auth/components/logout-button";
import { requireUser } from "@/server/session";

/** Lo único que depende de la sesión: se transmite aparte y el resto de la página sale al instante. */
async function SessionBar() {
  const user = await requireUser();
  return (
    <div className="flex items-center gap-4">
      <span className="text-sm text-zinc-600 dark:text-zinc-400">{user.name}</span>
      <LogoutButton />
    </div>
  );
}

export default function HomePage() {
  return (
    <div className="flex flex-1 flex-col">
      <header className="flex items-center justify-between border-b border-zinc-200 px-6 py-4 dark:border-zinc-800">
        <h1 className="text-lg font-semibold">Gestor de contactos</h1>
        <Suspense fallback={<span className="text-sm text-zinc-500">Cargando…</span>}>
          <SessionBar />
        </Suspense>
      </header>
      <main className="flex-1 px-6 py-8">
        <p className="text-zinc-600 dark:text-zinc-400">El listado de contactos llega en la siguiente etapa.</p>
      </main>
    </div>
  );
}
