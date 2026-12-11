import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { LoginForm } from "@/features/auth/components/login-form";
import { getCurrentUser } from "@/server/session";

export const metadata: Metadata = { title: "Iniciar sesión · Gestor de contactos" };

/** Si ya hay una sesión válida (verificada en la BD), no tiene sentido mostrar el login. */
async function RedirectIfSignedIn() {
  const user = await getCurrentUser();
  if (user !== null) redirect("/");
  return null;
}

export default function LoginPage() {
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-16">
      <div className="w-full max-w-sm rounded-lg border border-zinc-200 bg-white p-8 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
        <h1 className="mb-1 text-xl font-semibold">Gestor de contactos</h1>
        <p className="mb-6 text-sm text-zinc-600 dark:text-zinc-400">Inicia sesión para continuar.</p>
        <LoginForm />
      </div>
      <Suspense fallback={null}>
        <RedirectIfSignedIn />
      </Suspense>
    </main>
  );
}
