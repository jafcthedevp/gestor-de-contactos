-- Orden de móviles y correos dentro del contacto (0 = el principal, el que muestra el listado).
-- El id (UUID v7) no sirve para ordenar: dos filas creadas en el mismo milisegundo no tienen orden garantizado.
-- NOT NULL sin valor por defecto es seguro: todavía no se podían crear contactos, la tabla está vacía.

-- AlterTable
ALTER TABLE "contact_emails" ADD COLUMN     "position" SMALLINT NOT NULL;

-- AlterTable
ALTER TABLE "contact_phones" ADD COLUMN     "position" SMALLINT NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "contact_emails_contactId_position_key" ON "contact_emails"("contactId", "position");

-- CreateIndex
CREATE UNIQUE INDEX "contact_phones_contactId_position_key" ON "contact_phones"("contactId", "position");

