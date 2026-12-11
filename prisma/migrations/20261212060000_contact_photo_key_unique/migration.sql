-- R9/R10: cada foto guardada pertenece a un solo contacto. El índice también hace rápida la
-- búsqueda de la ruta /api/photos/<clave>, que solo sirve fotos de contactos activos.
-- Varios NULL (contactos sin foto) no chocan entre sí en un índice único de PostgreSQL.

-- CreateIndex
CREATE UNIQUE INDEX "contacts_photoKey_key" ON "contacts"("photoKey");
