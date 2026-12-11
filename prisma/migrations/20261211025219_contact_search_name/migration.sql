-- Spec §3/§5: columna derivada para buscar sin tildes ni mayúsculas (`'José' ILIKE '%jose%'` es falso).
-- NOT NULL sin valor por defecto es seguro: hasta esta migración no había forma de crear contactos,
-- así que la tabla está vacía en todo entorno.
ALTER TABLE "contacts" ADD COLUMN "searchName" VARCHAR(161) NOT NULL;
