/**
 * R12: qué cambió en un contacto, en el formato de `audit_logs.diff`: `{ campo: { antes, despues } }`.
 * Puro (sin BD) para poder probarlo solo.
 */

/** Lo que se audita de un contacto: lo que el usuario puede escribir. */
export type AuditedContact = {
  readonly type: string;
  readonly firstNames: string;
  readonly lastNames: string;
  readonly dni: string;
  readonly phones: readonly string[];
  readonly emails: readonly string[];
  readonly landlinePhone: string | null;
  /** R9/R10: nombre del archivo (UUID), no la imagen. Cambia al subir, reemplazar o quitar. */
  readonly photoKey: string | null;
};

type AuditValue = string | readonly string[] | null;
export type AuditChange = { readonly antes: AuditValue; readonly despues: AuditValue };
export type AuditDiff = Readonly<Record<string, AuditChange>>;

const AUDITED_FIELDS = [
  "type",
  "firstNames",
  "lastNames",
  "dni",
  "phones",
  "emails",
  "landlinePhone",
  "photoKey",
] as const satisfies ReadonlyArray<keyof AuditedContact>;

function sameValue(a: AuditValue, b: AuditValue): boolean {
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((value, index) => value === b[index]);
  }
  return a === b;
}

/** Campos que cambian de `before` a `after`. Con `before = null` (alta) se registran todos. */
export function diffContacts(before: AuditedContact | null, after: AuditedContact): AuditDiff {
  const diff: Record<string, AuditChange> = {};
  for (const field of AUDITED_FIELDS) {
    const antes = before === null ? null : before[field];
    const despues = after[field];
    if (before === null || !sameValue(antes, despues)) diff[field] = { antes, despues };
  }
  return diff;
}

/** R11 + R12: una eliminación lógica se registra como el cambio de `deletedAt`. */
export function deletionDiff(deletedAt: Date): AuditDiff {
  return { deletedAt: { antes: null, despues: deletedAt.toISOString() } };
}
