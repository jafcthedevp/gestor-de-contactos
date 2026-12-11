# Especificación — Gestor de contactos

> Documento fuente del proyecto. El agente debe de implementar **lo que dice aquí**;  
> si algo no está definido, se pregunta y se actualiza este archivo antes de escribir código.

## 1. Problema

Una pequeña empresa guarda clientes y proveedores en hojas de cálculo:

| Dolor                      | Cómo lo resuelve el sistema                                              |
| -------------------------- | ------------------------------------------------------------------------ |
| Se pierden datos           | Base de datos relacional + eliminación lógica (soft delete) + auditoría  |
| Contactos duplicados       | DNI único (restricción en BD, no solo en el formulario)                  |
| Cualquiera puede ver todo  | Login obligatorio, sin registro público, fotos servidas solo con sesión |

## 2. Alcance

**Incluido**: CRUD de contactos, búsqueda, login persistente, logout, alta de usuarios por script,
pantalla "Mi cuenta" para cambiar el propio correo y los propios móviles (R16).

**Fuera de alcance (y por qué)**:

- Registro público de usuarios: la empresa decide quién entra; un registro abierto rompe el punto 3 del problema.
- Roles/permisos finos: con pocos usuarios internos, todos los usuarios autenticados pueden gestionar contactos. Queda en "mejoras".
- Recuperación de contraseña por correo: requiere servidor SMTP; se resetea por script.

## 3. Modelo de datos

```
User (id, email UNIQUE, passwordHash, name, createdAt)
UserPhone (id, userId → User, number UNIQUE (E.164, R16), position)
Session (id, tokenHash UNIQUE, userId → User, expiresAt, createdAt)
Contact (id, type[CLIENTE|PROVEEDOR], firstNames, lastNames, searchName, dni, photoKey NULL UNIQUE,
         landlinePhone NULL (E.164, R14), createdAt, updatedAt, deletedAt NULL, createdById → User, updatedById → User)
ContactPhone (id, contactId → Contact, number E.164, position, label?)
ContactEmail (id, contactId → Contact, email, position, label?)
AuditLog (id, userId → User, action, contactId, at, diff JSON)
```

- Móviles y correos en tablas hijas (1:N) porque un contacto tiene "uno o más". `position` guarda el
orden en que se escribieron (0 = el principal, el que muestra el listado); el id no sirve para
ordenar porque dos filas creadas en el mismo milisegundo no tienen orden garantizado.
- `label` existe en el modelo pero esta entrega no lo usa (queda en NULL).
- Los móviles del usuario (R16) también van en una tabla hija y no en dos columnas
  (`mobilePhone1`, `mobilePhone2`), porque un índice único sobre `UserPhone.number` impide que dos
  usuarios tengan el mismo móvil; con dos columnas, la BD no puede impedir que el mismo número esté en la
  columna 1 de un usuario y en la 2 de otro. `position` es 0 (principal) o 1: un `CHECK` y el único
  `(userId, position)` hacen que la BD garantice el máximo de 2. El mínimo (R16) lo garantiza el servidor.
- El fijo es una columna de `Contact` porque es 0 o 1: la BD garantiza el máximo sin lógica extra.
- `dni` único **solo entre contactos no eliminados** (índice único parcial `WHERE deletedAt IS NULL`).
- `searchName` es un dato **derivado**, no lo escribe el usuario: `firstNames + " " + lastNames`
en minúsculas y sin tildes (§5). Lo calcula el servidor en cada alta y edición, en un solo lugar.
Existe porque la búsqueda de Postgres (`ILIKE`) no ignora tildes: `'José' ILIKE '%jose%'` es falso.
- `photoKey` es el nombre del archivo en `STORAGE_DIR` (UUID aleatorio + `.webp`), nunca una ruta ni
algo que escriba el usuario. Único: una foto pertenece a un solo contacto.

## 4. Reglas de negocio

Todas se validan **en el servidor** con un único esquema (zod) compartido; el formulario
reutiliza el mismo esquema solo para dar feedback rápido.

| #   | Regla                                                                                                                                                                                                                                                                                                                                                                 | Motivo                                                                                |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| R1  | Nombres y apellidos obligatorios, 2–80 caracteres cada uno, solo letras (incl. tildes y ñ), espacios, apóstrofo y guion. "Letra" = alfabeto latino con cualquier tilde o diéresis (á, ñ, ü, ç…), para admitir apellidos extranjeros comunes; quedan fuera dígitos, símbolos y otros alfabetos. Debe empezar y terminar con letra y no lleva dos separadores seguidos (`--`, `''`, `-'`, `Ana - María`): cada guion o apóstrofo va entre letras. Antes de validar se normaliza a Unicode NFC (una `é` pegada como `e` + tilde combinante cuenta como una letra), se recortan y colapsan espacios, y el apóstrofo tipográfico `’` se guarda como `'`. | Evita basura y duplicados por espacios. |
| R2  | DNI: exactamente 8 dígitos numéricos.                                                                                                                                                                                                                                                                                                                                 | Formato del DNI peruano (RENIEC).                                                     |
| R3  | No pueden existir dos contactos activos con el mismo DNI. Se garantiza con índice único en BD; el servidor traduce el error a un mensaje claro.                                                                                                                                                                                                                       | Es el dolor principal: duplicados. Validar solo en la app tiene condición de carrera. |
| R4  | Al menos 1 y máximo 5 teléfonos móviles (R5). El fijo (R14) es aparte y no cuenta para este mínimo.                                                                                                                                                                                                                                                                                                                                      | El enunciado exige "uno o más"; el tope evita abuso.                                  |
| R5  | Teléfono móvil = **prefijo de país** + **número**, en dos campos. El prefijo se elige en un desplegable (hoy solo `+51` Perú) y es la única fuente del código de país: el número **nunca** se re-interpreta para buscar un prefijo. El servidor solo comprueba que el prefijo esté en la lista permitida (`enum`). El usuario escribe solo el número: se eliminan espacios y guiones; si trae `+`, se rechaza ("el prefijo va en el selector"). Válido para `+51`: 9 dígitos que empiezan en 9. Se guarda en E.164 (`+51` + número). | Plan de numeración del MTC/OSIPTEL. El desplegable evita que el usuario escriba el prefijo y elimina la ambigüedad de "¿esto ya trae el 51?". E.164 permite detectar repetidos (R7). |
| R6  | Al menos 1 y máximo 5 correos, formato válido, guardados en minúsculas.                                                                                                                                                                                                                                                                                               | "Uno o más"; minúsculas evita duplicados por mayúsculas.                              |
| R7  | Dentro de un mismo contacto no se repiten móviles ni correos, comparando ya normalizados (móvil en E.164 según R5, correo en minúsculas según R6): `999 888 777` y `999-888-777` son el mismo número; `Ana@x.pe` y `ana@x.pe`, el mismo correo. El fijo (R14) es uno solo, así que no puede repetirse. **Entre contactos distintos sí se pueden repetir** (dos contactos de la misma empresa pueden compartir central o correo). La unicidad global solo aplica a la cuenta del usuario (R16). | Datos limpios sin bloquear casos reales: varias personas de un mismo proveedor comparten medios de contacto. |
| R8  | Un contacto **no** puede quedar sin medio de contacto: R4 y R6 lo garantizan.                                                                                                                                                                                                                                                                                         | Responde a la pregunta del enunciado.                                                 |
| R9  | Foto: JPEG, PNG o WebP, máximo 2 MB, máx. 4000×4000 px. El tipo se verifica por los *magic bytes*, no por la extensión ni el `Content-Type` del navegador, y libvips debe confirmar el mismo formato. Las dimensiones se leen de la cabecera **antes** de decodificar (una imagen chica en bytes pero enorme en píxeles se rechaza sin expandirla). Se gira según su orientación EXIF y se re-codifica a WebP 160×160 (el doble del avatar más grande, 80 px: nítida en pantallas de alta densidad sin bytes de más), recortada al centro para llenar el cuadrado; no conserva ningún metadato (EXIF/GPS, perfiles). Se guarda fuera de `public/` y solo se sirve con sesión, y solo si pertenece a un contacto activo. | Seguridad (archivos disfrazados, bombas de descompresión) y privacidad (metadatos, fotos de contactos eliminados). |
| R10 | La foto es **opcional**. Si no hay foto, se muestra un avatar generado con la inicial del primer nombre (no se guarda archivo). Al editar se puede subir, reemplazar o quitar; subir una y marcar «Quitar» a la vez es un error. Al reemplazar o quitar, el archivo anterior **se borra del disco** (la auditoría conserva su nombre, no la imagen). Al eliminar el contacto (R11) el archivo se conserva para poder recuperarlo, pero deja de servirse. | Muchos proveedores/clientes no tienen foto disponible; bloquear el alta por eso empujaría a la gente de vuelta a la hoja de cálculo. El modelo sí soporta foto, como pide el enunciado. |
| R11 | Eliminar es lógico (`deletedAt`). Un contacto eliminado no aparece en listados ni búsquedas y libera su DNI.                                                                                                                                                                                                                                                          | "Se pierden datos": se puede auditar/recuperar.                                       |
| R12 | Cada creación, edición y eliminación queda en `AuditLog` con usuario y fecha.                                                                                                                                                                                                                                                                                         | Trazabilidad.                                                                         |
| R13 | Tipo de contacto obligatorio: Cliente o Proveedor.                                                                                                                                                                                                                                                                                                                    | El caso habla de ambos.                                                               |
| R14 | Teléfono fijo: campo **opcional**, uno por contacto, solo Perú (sin desplegable). Se escribe como se marca dentro del país: **Lima** `01` + 7 dígitos; **provincias** `0` + código de área de 2 dígitos (41–84) + 6 dígitos. El `0` inicial es opcional; se eliminan espacios y guiones. Se guarda en E.164 sin el `0` (`01 1234567` → `+5111234567`). | Muchos proveedores tienen central fija. Separarlo del móvil deja una regla simple por campo. |
| R15 | Restaurar un contacto eliminado solo se permite si **ningún contacto activo** tiene su DNI. Si lo tiene, se rechaza con `DNI_DUPLICADO` indicando cuál es el contacto activo; el índice único de R3 lo garantiza también ante dos operaciones simultáneas. La restauración queda en `AuditLog` (R12). La pantalla para restaurar está **fuera del alcance** de esta entrega; la regla fija cómo debe comportarse cuando se construya. | R11 promete que se puede recuperar, pero el DNI liberado pudo reutilizarse: restaurar sin esta regla rompería R3. |
| R16 | Cuenta del usuario que inicia sesión: tiene **exactamente un correo** y de **0 a 2 móviles** (mismo formato que R5: prefijo del desplegable, hoy solo `+51`, + 9 dígitos que empiezan en 9, guardado en E.164). Un usuario creado por script empieza **sin móvil**; desde que guarda el primero, **siempre debe quedarle al menos uno**: puede reemplazar o eliminar cualquiera de sus móviles mientras le quede otro, y un cambio que lo dejaría sin móviles se rechaza (`MOVIL_REQUERIDO`). Ya con sesión iniciada, desde "Mi cuenta" puede cambiar su correo y sus móviles por otros que **ningún otro usuario** tenga registrado (comparando normalizados: correo en minúsculas, móvil en E.164); sus dos móviles tampoco pueden ser el mismo número. Lo garantizan los índices únicos de la BD, también ante dos cambios simultáneos; el servidor traduce el choque a `EMAIL_DUPLICADO` o `TELEFONO_DUPLICADO`. Cambiar el correo exige **escribir la contraseña actual** y **cierra las demás sesiones** del usuario (la actual sigue abierta). Cambiar solo los móviles no pide contraseña. No aplica a contactos (ver R7). | El correo es la credencial de acceso: si alguien encuentra una sesión abierta, sin la contraseña no puede apropiarse de la cuenta, y cerrar las otras sesiones expulsa a quien la estuviera usando. Únicos para que cada correo y móvil identifique a una sola persona. Un segundo móvil sirve de respaldo, y exigir al menos uno impide que la cuenta se quede sin forma de contacto una vez que la tuvo. |

## 5. Búsqueda

Un solo cuadro de texto que busca (sin distinguir mayúsculas ni tildes) en nombres, apellidos,
DNI, teléfono (móvil o fijo) y correo. Filtro opcional por tipo. Paginado de 20 en 20, en el servidor,
ordenado por apellidos y nombres. Solo contactos activos (R11). Máximo 100 caracteres de búsqueda.
`%` y `_` se buscan como texto (no son comodines).

El texto se limpia una vez (recortar y colapsar espacios) y se compara así; un contacto aparece si
coincide **cualquiera** de las filas:

| Campo | Dónde está | Qué se compara |
| --- | --- | --- |
| Nombres y apellidos | `contacts.searchName` | El texto en minúsculas y sin tildes, partido en palabras: **cada palabra** debe aparecer, en cualquier orden (`perez jose` encuentra a "José Pérez"). La ñ se trata como n (`pena` encuentra "Peña"). |
| Correo | `contact_emails.email` | El texto en minúsculas, contenido en algún correo. |
| DNI | `contacts.dni` | Solo si el texto, sin espacios ni guiones, son solo dígitos: contenido en el DNI. |
| Móvil | `contact_phones.number` | Solo si el texto, sin espacios, guiones ni `+`, son solo dígitos: contenido en algún móvil (`987 654 321` → `987654321`). |
| Fijo | `contacts.landlinePhone` | Igual que el móvil, pero quitando un `0` inicial (`01 1234567` → `11234567`), porque R14 guarda el fijo sin el `0`. |

Móvil y fijo siguen en columnas distintas (R4, R14); la búsqueda solo consulta las dos.
La normalización del texto es una función pura con sus pruebas, la misma que calcula `searchName`.

## 6. Autenticación y sesión persistente

- Sin registro público. Usuarios se crean con `npm run user:create` (y el seed crea uno de prueba).
- Contraseñas con **argon2id**. Mínimo 10 y máximo 128 caracteres; no se recortan (los espacios cuentan).
El máximo evita que alguien envíe megabytes para que el servidor los hashee.
- Correo del usuario: único, en minúsculas. Nombre visible: 2–100 caracteres. De 0 a 2 móviles, cada uno
único entre usuarios (R16).
- Cambio de correo (R16): pide la contraseña actual y borra las demás sesiones del usuario en la misma
transacción que actualiza el correo. Los fallos de contraseña usan **el mismo contador que el login**
(clave: correo actual + IP, §7): quien use una sesión abierta para adivinar la contraseña no obtiene
intentos extra, y si la pareja está bloqueada se rechaza sin verificar la contraseña.
- Sesión en BD: al iniciar sesión se genera un token aleatorio de 32 bytes; en la cookie va el
token y en la BD **solo su hash SHA-256** (si se filtra la BD, no se pueden secuestrar sesiones).
- Cookie `HttpOnly`, `Secure` (en producción), `SameSite=Lax`, `Path=/`, con `Max-Age` de 30 días
→ sobrevive a recargas y a cerrar el navegador. Expiración deslizante: si quedan < 15 días, se renueva.
En producción la cookie lleva el prefijo `__Host-` (el navegador exige `Secure`, `Path=/` y sin `Domain`).
- La vigencia real la decide la BD: al validar, si quedan < 15 días se extiende `expiresAt` otros 30.
- Un Server Component no puede escribir cookies (`node_modules/next/dist/docs/app/api-reference/functions/cookies.md`:
*"Setting cookies is not supported during Server Component rendering"*), así que `src/proxy.ts`
vuelve a emitir la cookie con `Max-Age = SESSION_TTL_DAYS` en cada navegación GET que ya traiga
la cookie, excluyendo los assets estáticos. Usa las mismas opciones que el login
(`activeSessionCookieOptions()`, un solo módulo: `src/server/session-config.ts`). Así la cookie
nunca vence antes que la sesión; si dura más, no importa, porque la BD la rechaza.
No se toca en POST: ahí corren las Server Actions y el logout borra la cookie en esa misma respuesta.
- Una sesión vencida se borra al detectarla; al iniciar sesión se borran las vencidas de ese usuario.
- Logout borra la fila de la sesión y la cookie.
- Todas las rutas excepto `/login` exigen sesión válida, verificada en el servidor (no solo en un middleware).
- Login: si el correo no existe se verifica la contraseña contra un hash falso, para que el tiempo
de respuesta no revele qué correos existen.

## 7. Seguridad (lista de amenazas)

| Amenaza                        | Mitigación                                                                                                                                                    |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Robo de contraseñas            | argon2id; mensaje de error genérico ("credenciales inválidas").                                                                                               |
| Fuerza bruta                   | **10 intentos fallidos** de un mismo email desde una misma IP → esa pareja queda bloqueada **15 minutos**. Se bloquea la pareja email+IP, **no la cuenta** (si no, un atacante podría dejar sin acceso al usuario real). Un login correcto reinicia el contador. Mensaje genérico ("Demasiados intentos, espera unos minutos") que no revela si el email existe. Valores en variables de entorno. La IP sale de `X-Forwarded-For` (último valor): en producción la app debe ir detrás de un proxy inverso que fije esa cabecera, porque si recibe peticiones directas el cliente puede inventarla. |
| Acceso sin login               | Verificación de sesión en cada página y en cada acción del servidor.                                                                                          |
| CSRF                           | `SameSite=Lax` + chequeo de `Origin` que hace Next.js en Server Actions.                                                                                      |
| XSS                            | React escapa por defecto; prohibido `dangerouslySetInnerHTML`; cabeceras de seguridad (CSP).                                                                  |
| Inyección SQL                  | Prisma con consultas parametrizadas; nada de SQL concatenado.                                                                                                 |
| Archivo malicioso subido       | Magic bytes, límite de tamaño, re-codificación con `sharp`, nombre aleatorio (UUID), guardado **fuera de** `public/` y servido por una ruta que exige sesión. |
| Exposición de datos personales | Fotos privadas; DNI enmascarado en el listado (`****5678`); `.env` fuera del repo.                                                                            |
| Secretos en el repo            | `.env` en `.gitignore`; `.env.example` sin valores reales; escaneo de secretos (gitleaks) en CI.                                                              |
| Uso excesivo del servidor      | **30 escrituras por minuto** por usuario autenticado (crear/editar/eliminar/subir foto, cambios en "Mi cuenta"). Al superarlo: error "demasiadas solicitudes" y no se procesa. Valores en variables de entorno, no en el código. |

## 8. Decisiones

- [x] R10: foto opcional; sin foto se muestra avatar con la inicial del primer nombre.
- [x] R5: el prefijo del móvil viene de un desplegable y se confía en él (solo se valida que esté en la lista); el usuario escribe solo el número.
- [x] R14: el fijo es un campo aparte, opcional y único.
- [x] R5: por ahora **solo `+51`**. Agregar un país exige primero escribir sus reglas de número en esta spec.
- [x] Rate limit por usuario en escrituras (sección 7).
- [x] Valores del rate limit: login 10 intentos fallidos por email+IP → bloqueo de 15 min; escrituras 30 / min por usuario (sección 7).
- [x] Búsqueda sin tildes con la columna derivada `searchName` en vez de la extensión `unaccent`: Prisma la consulta sin SQL a mano y la normalización se prueba con Vitest (sección 5).
- [x] R15: restaurar solo si el DNI no está en uso por un contacto activo; la pantalla queda como mejora.
- [x] R16: el usuario tiene un solo correo y de 0 a 2 móviles, todos únicos entre usuarios y editables en "Mi cuenta"; cambiar el correo pide la contraseña y cierra las demás sesiones.
- [x] R16: desde que el usuario guarda su primer móvil, siempre le queda al menos uno; puede reemplazar o eliminar cualquiera mientras quede otro. Máximo 2 (principal + respaldo).
- [x] R16 / §6: los fallos de contraseña al cambiar el correo comparten contador con el login (correo actual + IP), en vez de tener uno propio que daría intentos extra.
- [x] §7: los cambios en "Mi cuenta" cuentan para el límite de escrituras por usuario.
- [x] R7: móviles y correos se pueden repetir entre contactos distintos; solo no dentro del mismo.
- [x] R10: reemplazar o quitar la foto borra el archivo anterior; eliminar el contacto lo conserva sin servirlo (R11).
