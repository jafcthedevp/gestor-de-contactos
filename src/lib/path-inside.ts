import path from "node:path";

/** ¿`child` es `parent` o está dentro de él? Compara rutas absolutas ya resueltas. */
export function isInsideDirectory(parent: string, child: string): boolean {
  const relative = path.relative(path.resolve(parent), path.resolve(child));
  return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative));
}
