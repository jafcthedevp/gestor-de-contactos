-- R16: móviles del usuario (de 0 a 2), únicos entre TODOS los usuarios. Tabla hija y no dos columnas:
-- un índice único sobre una sola columna `number` es lo que impide que dos usuarios compartan móvil.
-- El mínimo (desde el primero, siempre al menos uno) lo garantiza el servidor; el máximo, la BD.

-- CreateTable
CREATE TABLE "user_phones" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "number" VARCHAR(16) NOT NULL,
    "position" SMALLINT NOT NULL,

    CONSTRAINT "user_phones_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "user_phones_number_key" ON "user_phones"("number");

-- CreateIndex
CREATE UNIQUE INDEX "user_phones_userId_position_key" ON "user_phones"("userId", "position");

-- AddForeignKey
ALTER TABLE "user_phones" ADD CONSTRAINT "user_phones_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- =====================================================================
-- Agregado a mano: Prisma no expresa CHECK en schema.prisma.
-- =====================================================================

-- R16: máximo 2 móviles. Con el único (userId, position), solo caben las posiciones 0 (principal) y 1.
ALTER TABLE "user_phones" ADD CONSTRAINT "user_phones_position_check" CHECK ("position" IN (0, 1));
