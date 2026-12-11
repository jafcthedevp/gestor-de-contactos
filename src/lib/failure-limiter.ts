/**
 * Límite de intentos fallidos (spec §7, fuerza bruta en el login).
 *
 * Cuenta fallos por clave dentro de una ventana que empieza con el primer fallo. Al llegar a
 * `maxFailures`, la clave queda bloqueada `lockoutMs`. Un acierto la reinicia (`reset`).
 * Puro y en memoria: el reloj se inyecta para poder probarlo sin esperar minutos.
 */
export type FailureLimiterOptions = {
  readonly maxFailures: number;
  /** Ventana en la que se cuentan los fallos. */
  readonly windowMs: number;
  /** Cuánto dura el bloqueo una vez alcanzado el máximo. */
  readonly lockoutMs: number;
  /** Fuente del tiempo actual en ms (por defecto el reloj del sistema). */
  readonly now?: () => number;
  /** Cuando hay más claves que esto, se purgan las vencidas antes de agregar otra. */
  readonly sweepThreshold?: number;
};

type Entry = { failures: number; windowStartedAt: number; blockedUntil: number | null };

export type FailureLimiter = {
  isBlocked(key: string): boolean;
  /** Registra un fallo. Devuelve true si con este fallo la clave quedó bloqueada. */
  registerFailure(key: string): boolean;
  reset(key: string): void;
  size(): number;
};

const DEFAULT_SWEEP_THRESHOLD = 10_000;

export function createFailureLimiter(options: FailureLimiterOptions): FailureLimiter {
  const now = options.now ?? Date.now;
  const sweepThreshold = options.sweepThreshold ?? DEFAULT_SWEEP_THRESHOLD;
  const entries = new Map<string, Entry>();

  function isExpired(entry: Entry, at: number): boolean {
    if (entry.blockedUntil !== null) return entry.blockedUntil <= at;
    return entry.windowStartedAt + options.windowMs <= at;
  }

  /** Devuelve la entrada vigente de la clave; si venció, la borra. */
  function current(key: string, at: number): Entry | undefined {
    const entry = entries.get(key);
    if (entry !== undefined && isExpired(entry, at)) {
      entries.delete(key);
      return undefined;
    }
    return entry;
  }

  function sweep(at: number): void {
    for (const [key, entry] of entries) {
      if (isExpired(entry, at)) entries.delete(key);
    }
  }

  return {
    isBlocked(key) {
      const entry = current(key, now());
      return entry !== undefined && entry.blockedUntil !== null;
    },

    registerFailure(key) {
      const at = now();
      const entry = current(key, at);
      if (entry === undefined) {
        if (entries.size >= sweepThreshold) sweep(at);
        entries.set(key, { failures: 1, windowStartedAt: at, blockedUntil: null });
        return options.maxFailures <= 1 ? block(key, at) : false;
      }
      if (entry.blockedUntil !== null) return true;
      entry.failures += 1;
      return entry.failures >= options.maxFailures ? block(key, at) : false;
    },

    reset(key) {
      entries.delete(key);
    },

    size() {
      return entries.size;
    },
  };

  function block(key: string, at: number): true {
    const entry = entries.get(key);
    if (entry !== undefined) entry.blockedUntil = at + options.lockoutMs;
    return true;
  }
}
