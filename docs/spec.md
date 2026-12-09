# Especificación — Gestor de contactos

> Documento fuente de verdad del proyecto. El agente de IA implementa **lo que dice aquí**;
> si algo no está definido, se pregunta y se actualiza este archivo antes de escribir código.

## 1. Problema

Una pequeña empresa guarda clientes y proveedores en hojas de cálculo:

| Dolor                      | Cómo lo resuelve el sistema                                              |
| -------------------------- | ------------------------------------------------------------------------ |
| Se pierden datos           | Base de datos relacional + eliminación lógica (soft delete) + auditoría  |
| Contactos duplicados       | DNI único (restricción en BD, no solo en el formulario)                  |
| Cualquiera puede ver todo  | Login obligatorio, sin registro público, fotos servidas solo con sesión |

## 2. Alcance

**Incluido**: CRUD de contactos, búsqueda, login persistente, logout, alta de usuarios por script.

**Fuera de alcance (y por qué)**:
- Registro público de usuarios: la empresa decide quién entra; un registro abierto rompe el punto 3 del problema.
- Roles/permisos finos: con pocos usuarios internos, todos los usuarios autenticados pueden gestionar contactos. Queda en "mejoras".
- Recuperación de contraseña por correo: requiere servidor SMTP; se resetea por script.

## 3. Modelo de datos

```
User (id, email UNIQUE, passwordHash, name, createdAt)
Session (id, tokenHash UNIQUE, userId → User, expiresAt, createdAt)
Contact (id, type[CLIENTE|PROVEEDOR], firstNames, lastNames, dni, photoKey,
         createdAt, updatedAt, deletedAt NULL, createdById → User, updatedById → User)
ContactPhone (id, contactId → Contact, number E.164, label?)
ContactEmail (id, contactId → Contact, email, label?)
AuditLog (id, userId → User, action, contactId, at, diff JSON)
```

- Teléfonos y correos en tablas hijas (1:N) porque un contacto tiene "uno o más".
- `dni` único **solo entre contactos no eliminados** (índice único parcial `WHERE deletedAt IS NULL`).

## 4. Reglas de negocio

Todas se validan **en el servidor** con un único esquema (zod) compartido; el formulario
reutiliza el mismo esquema solo para dar feedback rápido.

| #   | Regla | Motivo |
| --- | ----- | ------ |
| R1  | Nombres y apellidos obligatorios, 2–80 caracteres cada uno, solo letras (incl. tildes y ñ), espacios, apóstrofo y guion. Se recortan y colapsan espacios. | Evita basura y duplicados por espacios. |
| R2  | DNI: exactamente 8 dígitos numéricos. | Formato del DNI peruano (RENIEC). |
| R3  | No pueden existir dos contactos activos con el mismo DNI. Se garantiza con índice único en BD; el servidor traduce el error a un mensaje claro. | Es el dolor principal: duplicados. Validar solo en la app tiene condición de carrera. |
| R4  | Al menos 1 y máximo 5 teléfonos. | El enunciado exige "uno o más"; el tope evita abuso. |
| R5  | Teléfono válido en Perú. Se aceptan espacios, guiones y prefijo `+51`/`51`, y se normaliza a E.164 (`+51…`). Válidos: **móvil** 9 dígitos que empieza en 9; **fijo Lima** `01` + 7 dígitos; **fijo provincias** código de área de 2 dígitos (41–84) + 6 dígitos. | Plan de numeración del MTC/OSIPTEL. Normalizar permite detectar repetidos. |
| R6  | Al menos 1 y máximo 5 correos, formato válido, guardados en minúsculas. | "Uno o más"; minúsculas evita duplicados por mayúsculas. |
| R7  | Dentro de un mismo contacto no se repiten teléfonos ni correos (comparando normalizados). | Datos limpios. |
| R8  | Un contacto **no** puede quedar sin medio de contacto: R4 y R6 lo garantizan. | Responde a la pregunta del enunciado. |
| R9  | Foto: JPEG, PNG o WebP, máximo 2 MB, máx. 4000×4000 px. El tipo se verifica por los *magic bytes*, no por la extensión ni el `Content-Type` del navegador. Se re-codifica a WebP 512×512 (elimina EXIF/GPS). | Seguridad (archivos disfrazados) y privacidad (metadatos). |
| R10 | La foto es obligatoria al crear; al editar se puede reemplazar pero no quitar. | El enunciado la pide como dato mínimo. **(Decisión a confirmar)** |
| R11 | Eliminar es lógico (`deletedAt`). Un contacto eliminado no aparece en listados ni búsquedas y libera su DNI. | "Se pierden datos": se puede auditar/recuperar. |
| R12 | Cada creación, edición y eliminación queda en `AuditLog` con usuario y fecha. | Trazabilidad. |
| R13 | Tipo de contacto obligatorio: Cliente o Proveedor. | El caso habla de ambos. |

## 5. Búsqueda

Un solo cuadro de texto que busca (sin distinguir mayúsculas ni tildes) en nombres, apellidos,
DNI, teléfono y correo. Filtro opcional por tipo. Paginado de 20 en 20, en el servidor.

## 6. Autenticación y sesión persistente

- Sin registro público. Usuarios se crean con `npm run user:create` (y el seed crea uno de prueba).
- Contraseñas con **argon2id**. Mínimo 10 caracteres.
- Sesión en BD: al iniciar sesión se genera un token aleatorio de 32 bytes; en la cookie va el
  token y en la BD **solo su hash SHA-256** (si se filtra la BD, no se pueden secuestrar sesiones).
- Cookie `HttpOnly`, `Secure` (en producción), `SameSite=Lax`, `Path=/`, con `Max-Age` de 30 días
  → sobrevive a recargas y a cerrar el navegador. Expiración deslizante: si quedan < 15 días, se renueva.
- Logout borra la fila de la sesión y la cookie.
- Todas las rutas excepto `/login` exigen sesión válida, verificada en el servidor (no solo en un middleware).

## 7. Seguridad (lista de amenazas)

| Amenaza | Mitigación |
| ------- | ---------- |
| Robo de contraseñas | argon2id; mensaje de error genérico ("credenciales inválidas"). |
| Fuerza bruta | Límite de intentos fallidos por email+IP en ventana de 15 min. |
| Acceso sin login | Verificación de sesión en cada página y en cada acción del servidor. |
| CSRF | `SameSite=Lax` + chequeo de `Origin` que hace Next.js en Server Actions. |
| XSS | React escapa por defecto; prohibido `dangerouslySetInnerHTML`; cabeceras de seguridad (CSP). |
| Inyección SQL | Prisma con consultas parametrizadas; nada de SQL concatenado. |
| Archivo malicioso subido | Magic bytes, límite de tamaño, re-codificación con `sharp`, nombre aleatorio (UUID), guardado **fuera de `public/`** y servido por una ruta que exige sesión. |
| Exposición de datos personales | Fotos privadas; DNI enmascarado en el listado (`****5678`); `.env` fuera del repo. |
| Secretos en el repo | `.env` en `.gitignore`; `.env.example` sin valores reales. |

## 8. Decisiones abiertas

- [ ] R10: ¿foto obligatoria u opcional con avatar de iniciales?
