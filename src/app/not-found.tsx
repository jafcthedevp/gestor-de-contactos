import Link from "next/link";
import { buttonClasses } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 px-6 py-16 text-center">
      <h1 className="text-xl font-semibold">No encontrado</h1>
      <p className="text-zinc-600 dark:text-zinc-400">La página o el contacto no existe, o fue eliminado.</p>
      <Link href="/" className={buttonClasses("secondary")}>
        Volver al inicio
      </Link>
    </main>
  );
}
