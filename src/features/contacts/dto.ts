import type { ContactType } from "./schema";

/** Fila del listado. El DNI va enmascarado (spec §7); el completo solo está en el detalle. */
export type ContactListItemDTO = {
  readonly id: string;
  readonly type: ContactType;
  readonly firstNames: string;
  readonly lastNames: string;
  readonly maskedDni: string;
  /** El primer móvil escrito (R4 garantiza que existe). E.164. */
  readonly mainMobilePhone: string;
  /** El primer correo escrito (R6 garantiza que existe). */
  readonly mainEmail: string;
  /** Ruta autenticada de la foto, o null para mostrar la inicial (R10). */
  readonly photoUrl: string | null;
};

export type ContactListPageDTO = {
  readonly items: readonly ContactListItemDTO[];
  readonly total: number;
  readonly page: number;
  readonly pageCount: number;
};

export type ContactDetailDTO = {
  readonly id: string;
  readonly type: ContactType;
  readonly firstNames: string;
  readonly lastNames: string;
  readonly dni: string;
  /** En el orden en que se escribieron; E.164. */
  readonly mobilePhones: readonly string[];
  readonly emails: readonly string[];
  /** E.164 o null (R14). */
  readonly landlinePhone: string | null;
  /** Ruta autenticada de la foto, o null para mostrar la inicial (R10). */
  readonly photoUrl: string | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly createdByName: string;
  readonly updatedByName: string;
};
