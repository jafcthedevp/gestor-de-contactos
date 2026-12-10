/** Lo único de un usuario que sale de la capa de datos. Nunca incluye passwordHash. */
export type UserDTO = {
  readonly id: string;
  readonly email: string;
  readonly name: string;
};
