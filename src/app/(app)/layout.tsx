import Link from "next/link";
import { Suspense } from "react";
import { ACCOUNT_PATH } from "@/features/account/paths";
import { LogoutButton } from "@/features/auth/components/logout-button";
import { CONTACTS_PATH } from "@/features/contacts/paths";
import { requireUser } from "@/server/session";

/** Lo único del encabezado que depende de la sesión: se transmite aparte y el resto sale al instante. */
async function SessionBar() {
  const user = await requireUser();
  return (
    <div className="flex items-center gap-4">
      <span className="text-sm text-zinc-600 dark:text-zinc-400">{user.name}</span>
      <Link href={ACCOUNT_PATH} className="text-sm font-medium underline-offset-4 hover:underline">
        Mi cuenta
      </Link>
      <LogoutButton />
    </div>
  );
}

/**
 * Marco de las pantallas con sesión. El layout NO es la barrera de seguridad (no se vuelve a
 * ejecutar en cada navegación): cada página y cada consulta llaman a `requireUser()`.
 */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex flex-1 flex-col">
      <header className="flex items-center justify-between gap-4 border-b border-zinc-200 px-6 py-4 dark:border-zinc-800">
        <Link href={CONTACTS_PATH} className="text-lg font-semibold">
          Gestor de contactos
        </Link>
        <Suspense fallback={<span className="text-sm text-zinc-500">Cargando…</span>}>
          <SessionBar />
        </Suspense>
      </header>
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-6 py-8">{children}</main>
    </div>
  );
}
