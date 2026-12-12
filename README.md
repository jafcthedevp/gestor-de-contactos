# Gestor de contactos

![CI](https://github.com/jafcthedevp/gestor-de-contactos/actions/workflows/ci.yml/badge.svg?branch=master)
![CodeQL](https://github.com/jafcthedevp/gestor-de-contactos/actions/workflows/codeql.yml/badge.svg?branch=master)

Sistema web para que una pequeña empresa gestione sus **clientes y proveedores** en lugar de
hojas de cálculo: sin datos perdidos, sin contactos duplicados y solo para usuarios autorizados.

> **Estado: completo según [`docs/spec.md`](docs/spec.md).** Lo que quedó fuera, y por qué, está en
> el alcance de la spec (§2) y en [Qué mejoraría con más tiempo](#qué-mejoraría-con-más-tiempo).

| Documento | Contenido |
| --- | --- |
| [`docs/spec.md`](docs/spec.md) | **Fuente de verdad**: reglas de negocio R1–R16, modelo de datos, sesión, amenazas |
| [`docs/architecture.md`](docs/architecture.md) | Estructura de carpetas, capas, manejo de errores, CI |
| [`CLAUDE.md`](CLAUDE.md) / [`AGENTS.md`](AGENTS.md) | Instrucciones y reglas con las que trabajó el agente de IA |

---

## Avance

- [x] Especificación y reglas de negocio
- [x] Esqueleto Next.js 16 + TypeScript estricto + reglas de ESLint
- [x] CI en GitHub Actions (lint, tipos, build, secretos, dependencias, CodeQL)
- [x] Base de datos: PostgreSQL 17 en Docker + Prisma 7 + migración inicial (con índice parcial de DNI)
- [x] Usuarios: contraseñas con argon2id, script de creación y usuario de prueba (+ Vitest en CI)
- [x] Login con sesión persistente, logout y límite de intentos (+ pruebas de integración en CI)
- [x] Validaciones de contactos (zod, R1–R14) con pruebas unitarias
- [x] CRUD de contactos con auditoría, búsqueda sin tildes y paginado (+ pruebas de integración)
- [x] Foto del contacto (R9, R10): subir, reemplazar y quitar; servida solo con sesión
- [x] "Mi cuenta" (R16): cambiar el correo (con la contraseña actual) y hasta 2 móviles
- [x] Pruebas end-to-end en un navegador real (Playwright, + job en CI)

---

## Cómo levantar el proyecto

### Requisitos

- **Node.js 24** (versión fijada en `.nvmrc`; con nvm: `nvm use`)
- **Docker Desktop** (para PostgreSQL)
- Git

### Pasos

```bash
git clone https://github.com/jafcthedevp/gestor-de-contactos.git
cd gestor-de-contactos

# 1. Variables de entorno: copia el ejemplo y cambia las contraseñas
#    (POSTGRES_PASSWORD, la misma dentro de DATABASE_URL, y SEED_USER_PASSWORD).
#    .env nunca se sube al repo.
cp .env.example .env

# 2. Base de datos (PostgreSQL 17 en Docker, solo accesible desde localhost)
docker compose up -d --wait

# 3. Dependencias (también genera el cliente de Prisma)
npm ci

# 4. Crear las tablas
npm run db:deploy

# 5. Crear el usuario de prueba (correo y contraseña: SEED_USER_* de tu .env)
npm run db:seed

# 6. Levantar la app
npm run dev            # http://localhost:3000

# Opcional: base de pruebas (TEST_DATABASE_URL), para correr las pruebas de integración
npm run db:test:reset
npm run test:integration

# Opcional: pruebas end-to-end (construye la app y la arranca en el puerto 3100, contra la BD de pruebas)
npx playwright install chromium   # una sola vez
npm run test:e2e
```

Las fotos de contactos se guardan en `STORAGE_DIR` (por defecto `./storage/photos`, se crea sola
al subir la primera y está en `.gitignore`). La app no arranca si esa carpeta está dentro de
`public/`, porque las fotos quedarían accesibles sin sesión.

### Usuarios

No hay registro público (spec §2): los usuarios se crean por consola.

```bash
npm run user:create -- --email ana@empresa.pe --name "Ana Pérez"
```

La contraseña se pide por teclado sin mostrarla, dos veces (mínimo 10 caracteres). Nunca se pasa
como argumento, porque quedaría en el historial del shell; en automatizaciones se envía por la
entrada estándar: `echo "$CLAVE" | npm run user:create -- --email … --name …`.

`npm run db:seed` crea el usuario de prueba con los datos de `SEED_USER_*`. Es idempotente (si ya
existe no lo toca) y se niega a correr con `NODE_ENV=production`.

Un usuario empieza sin móvil. Ya con sesión, en **Mi cuenta** (enlace del encabezado) registra hasta
2 móviles, principal y respaldo (R16). Desde que guarda el primero siempre debe quedarle al menos uno.
Ahí también cambia su correo: pide la contraseña actual y cierra sus sesiones en otros dispositivos.

### Comandos de base de datos

| Comando | Qué hace |
| --- | --- |
| `npm run db:deploy` | Aplica las migraciones pendientes (no crea migraciones nuevas) |
| `npm run db:migrate` | Desarrollo: crea una migración a partir de cambios en `schema.prisma` y la aplica |
| `npm run db:test:reset` | Borra y vuelve a crear la **BD de pruebas** (`TEST_DATABASE_URL`), aplica las migraciones y carga el usuario de prueba. No toca la de desarrollo |
| `docker compose down` | Detiene Postgres (los datos quedan en el volumen `pgdata`) |
| `docker compose down -v` | Detiene Postgres **y borra todos los datos** |

### Comandos de verificación

| Comando | Qué hace |
| --- | --- |
| `npm run lint` | ESLint sin advertencias permitidas |
| `npm run typecheck` | Genera tipos de rutas de Next y ejecuta `tsc --noEmit` |
| `npm test` | Pruebas unitarias (Vitest) |
| `npm run test:integration` | Pruebas contra la BD de pruebas (`TEST_DATABASE_URL`; antes, `npm run db:test:reset`) |
| `npm run test:e2e` | Pruebas end-to-end con Playwright: construye la app de producción y la prueba en Chromium contra la BD de pruebas (antes, `npm run db:test:reset`) |
| `npm run check` | Lint, tipos y pruebas unitarias; el CI exige esto y además integración, e2e y build |
| `npm run build` | Build de producción |

---

## Reglas de negocio

Todas se validan **en el servidor**; la pantalla solo repite la validación para dar feedback
rápido. Detalle completo en [`docs/spec.md`](docs/spec.md#4-reglas-de-negocio).

| # | Regla | Por qué |
| --- | --- | --- |
| R1 | Nombres y apellidos obligatorios, 2–80 caracteres, solo letras (con tildes y ñ), espacios, apóstrofo y guion, sin dos separadores seguidos; se normaliza a NFC | Evita basura y duplicados por espacios |
| R2 | DNI de exactamente 8 dígitos | Formato del DNI peruano |
| R3 | **No hay dos contactos activos con el mismo DNI**, garantizado por un índice único en la BD | Es el problema principal (duplicados); validar solo en la app tiene condición de carrera |
| R4 | De 1 a 5 teléfonos móviles | El caso pide "uno o más"; el tope evita abuso |
| R5 | Móvil = prefijo de país (desplegable, hoy solo `+51`) + número de 9 dígitos que empieza en 9; se guarda en E.164 | El desplegable elimina la ambigüedad de "¿ya trae el 51?"; E.164 permite detectar repetidos |
| R6 | De 1 a 5 correos válidos, guardados en minúsculas | Evita duplicados por mayúsculas |
| R7 | Sin móviles ni correos repetidos dentro de un contacto, comparando ya normalizados (`999 888 777` = `999-888-777`). Entre contactos distintos **sí** se pueden repetir | Datos limpios sin bloquear casos reales (dos personas de un mismo proveedor comparten central) |
| R8 | Un contacto nunca queda sin medio de contacto (lo garantizan R4 y R6) | Responde a la pregunta del enunciado |
| R9 | Foto JPEG/PNG/WebP, máx. 2 MB y 4000×4000 px; tipo verificado por *magic bytes*; se re-codifica a WebP 160×160 sin metadatos; solo se sirve con sesión | Archivos disfrazados, bombas de descompresión y fuga de GPS/EXIF |
| R10 | Foto **opcional**; sin foto se muestra un avatar con la inicial. Reemplazar o quitar borra el archivo anterior | No bloquear el alta por no tener foto; una foto quitada no queda guardada |
| R11 | Eliminar es lógico (*soft delete*); libera el DNI | "Se pierden datos": se puede recuperar y auditar |
| R12 | Toda creación, edición y eliminación queda en un registro de auditoría | Saber quién cambió qué |
| R13 | Tipo obligatorio: Cliente o Proveedor | El caso habla de ambos |
| R14 | Teléfono fijo opcional (uno), formato peruano: Lima `01` + 7 dígitos, provincias `0` + código 41–84 + 6 dígitos | Muchos proveedores tienen central fija; campo aparte = regla simple |
| R15 | Restaurar un eliminado solo si ningún contacto activo usa su DNI | R11 libera el DNI; restaurar sin esta regla rompería R3 |
| R16 | El usuario tiene un solo correo y de 0 a 2 móviles, todos únicos entre usuarios; los cambia en "Mi cuenta". Desde que guarda el primer móvil siempre le queda al menos uno. Cambiar el correo pide la contraseña y cierra las demás sesiones | El correo es la credencial de acceso; el segundo móvil sirve de respaldo |

---

## Decisiones principales

### Stack

| Pieza | Elección | Por qué |
| --- | --- | --- |
| Framework | **Next.js 16** (App Router, Server Actions) | Pantallas y servidor en un solo proyecto (monolito), TypeScript de punta a punta |
| Base de datos | **PostgreSQL** en Docker | Relacional; soporta el índice único **parcial** que necesita R3 + R11 |
| ORM | **Prisma** | Consultas parametrizadas (sin inyección SQL), migraciones versionadas, tipos generados |
| Validación | **zod** | Un esquema compartido servidor/cliente; los tipos se derivan del esquema |
| Estilos | Tailwind CSS | Sin librería de componentes pesada: cada componente se puede explicar |

### Arquitectura

Monolito modular **por funcionalidad, con capas**. Resumen (detalle en
[`docs/architecture.md`](docs/architecture.md)):

```
app/ (rutas)  →  features/<x>/actions → service → repository  →  PostgreSQL
                              ↘ schema.ts (zod, reglas puras)
```

Descarté una arquitectura hexagonal completa: con una sola base de datos, las interfaces por
repositorio agregan indirección sin beneficio en un proyecto de este tamaño.

### Modelo de datos

```mermaid
erDiagram
    User ||--o{ Session : tiene
    User ||--o{ UserPhone : "0..2 móviles"
    User ||--o{ AuditLog : registra
    Contact ||--|{ ContactPhone : "1..5 móviles"
    Contact ||--|{ ContactEmail : "1..5 correos"
    Contact ||--o{ AuditLog : "historial"
    Contact {
        string type "CLIENTE | PROVEEDOR"
        string firstNames
        string lastNames
        string searchName "derivado: sin tildes, para buscar"
        string dni "único entre activos"
        string landlinePhone "opcional, E.164"
        string photoKey "opcional, único: UUID.webp en STORAGE_DIR"
        datetime deletedAt "soft delete"
    }
```

- Móviles y correos en tablas hijas porque son "uno o más", con una columna `position` que guarda
  el orden en que se escribieron (el primero es el que muestra el listado).
- `searchName` (nombres + apellidos en minúsculas y sin tildes) lo calcula el servidor: así la
  búsqueda ignora tildes sin extensiones de Postgres ni SQL a mano.
- El fijo es una columna porque es 0 o 1: la BD garantiza el máximo sin código extra.
- Los móviles del usuario (R16) también van en una tabla hija y no en dos columnas: así un solo
  índice único sobre el número impide que dos usuarios compartan móvil. Un `CHECK` de `position`
  (0 o 1) deja que la BD garantice el máximo de 2; el mínimo lo aplica el servidor con la fila del
  usuario bloqueada, para que dos cambios simultáneos no lo dejen sin móviles.
- IDs **UUID v7**: no revelan cuántos registros hay (como sí lo haría 1, 2, 3…) y se ordenan por fecha.
- La BD es una **segunda barrera** detrás de la validación zod: índice único parcial de DNI
entre activos (`WHERE "deletedAt" IS NULL`), `CHECK` de formato de DNI y de correos en
minúsculas, y `UNIQUE (contacto, teléfono)` / `(contacto, correo)`. Prisma no expresa
índices parciales ni `CHECK`, así que viven en SQL dentro de la
[migración inicial](prisma/migrations).

### Sesión persistente

Sesión guardada en la base de datos (sin librería de autenticación, para poder explicar cada paso):

1. Al iniciar sesión se genera un token aleatorio de 32 bytes.
2. El navegador recibe el token en una cookie `HttpOnly`, `SameSite=Lax`, `Secure` en producción,

   con duración de **30 días** → sobrevive a recargas y a cerrar el navegador.
3. La BD guarda **solo el hash SHA-256** del token: si se filtra la BD, no se pueden robar sesiones.
4. Expiración deslizante: si quedan menos de 15 días, se renueva al usarla. La BD decide la

   vigencia; como Next no deja escribir cookies al renderizar una página, el `proxy` renueva el
    `Max-Age` de la cookie en cada navegación (la cookie nunca vence antes que la sesión).
5. Cerrar sesión borra la fila y la cookie.
6. En producción la cookie se llama `__Host-sesion`: el navegador exige `Secure` y `Path=/`.
7. La barrera real es `requireUser()`, que consulta la BD. El `proxy` solo redirige a `/login`

   cuando no hay cookie, sin consultar la BD (corre en cada petición, incluidos los prefetch).

### Seguridad

| Riesgo                   | Qué hicimos                                                                                                                                                                          |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Contraseñas filtradas    | Hash **argon2id**; mensaje de error genérico al fallar el login; con un correo inexistente se verifica contra un hash falso para que el tiempo de respuesta no lo delate             |
| Fuerza bruta             | 10 intentos fallidos por email + IP → bloqueo de 15 min (se bloquea la pareja, no la cuenta). La contraseña que pide "Mi cuenta" para cambiar el correo usa el mismo contador, así una sesión abierta no da intentos extra. La IP sale de `X-Forwarded-For`: en producción hace falta un proxy inverso que la fije |
| Sesión ajena abierta     | Cambiar el correo (la credencial de acceso) pide la contraseña actual y cierra las demás sesiones del usuario                                                                       |
| Páginas sin protección   | La sesión se valida en el servidor en cada página y acción (el `proxy` de Next es solo un primer filtro)                                                                             |
| Archivos maliciosos      | Tipo por *magic bytes*, límite de tamaño, re-codificación, nombre aleatorio, guardados **fuera de** `public/` y servidos solo con sesión                                             |
| Datos personales         | Fotos privadas, DNI enmascarado en el listado, nada de datos personales en logs                                                                                                      |
| Uso abusivo              | 30 escrituras por minuto por usuario (contactos, fotos y cambios en "Mi cuenta")                                                                                                     |
| Claves en el repo        | `.env` ignorado, `.env.example` sin valores reales, gitleaks en CI sobre todo el historial                                                                                           |
| Dependencias vulnerables | `npm audit` en CI, Dependabot, CodeQL                                                                                                                                                |

---

## Cómo trabajé con la IA

**Agente**: Claude Code (Claude Opus), guiado por [`CLAUDE.md`](CLAUDE.md) y por la spec.

**Método**: primero la spec, después el código. Las reglas de negocio se escriben en
`docs/spec.md` y se revisan **antes** de implementar; el agente debe citar la regla que
implementa (p. ej. "R5") y detenerse si algo no está definido. Cada etapa se revisa como diff
antes del commit.

### Qué propuso la IA que corregí o descarté

| Propuesta                                                                                                      | Qué pasó                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| -------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `create-next-app` generó un `.gitignore` con `.env*`                                                           | **Corregido**: también ignoraba `.env.example`, que debe subirse. Se agregó la excepción y se verificó con `git check-ignore`.                                                                                                                                                                                                                                                                                                                                                                       |
| Foto obligatoria al crear el contacto (R10)                                                                    | **Cambiado**: foto opcional con avatar de inicial, para no bloquear el alta.                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Teléfono en un solo campo, aceptando `+51`/`51` dentro del número (R5)                                         | **Cambiado**: el prefijo va en un desplegable y el número nunca se re-interpreta; el fijo pasó a un campo propio (R14). Elimina la ambigüedad de si el número ya trae el código de país.                                                                                                                                                                                                                                                                                                             |
| Usar NextAuth / arquitectura hexagonal completa                                                                | **Descartado**: ocultan o complican justo lo que hay que poder explicar.                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Instalar Prisma con `npm install prisma`                                                                       | **Corregido**: el tag `latest` de npm apuntaba a `8.0.0-rc.42`, una versión candidata. Se fijó la última estable, **7.10.1**.                                                                                                                                                                                                                                                                                                                                                                        |
| `prisma init` generó `url: process.env["DATABASE_URL"]`                                                        | **Corregido**: con la variable vacía pasaba en silencio. Se usa `env("DATABASE_URL")`, que falla con un mensaje claro (lo que recomienda la propia documentación de v7).                                                                                                                                                                                                                                                                                                                             |
| `prisma init` agregó ~80 archivos de "skills" para agentes (`.agents/skills/`)                                 | **Descartado**: se ejecutó `init` en una carpeta temporal y solo se copió lo necesario. No se meten instrucciones de terceros en lo que lee el agente; se usaron solo como documentación de la versión instalada.                                                                                                                                                                                                                                                                                    |
| Generar el cliente de Prisma en `postinstall`                                                                  | **Ajustado**: se comprobó que, sin `DATABASE_URL`, `npm ci` falla. En lugar de relajar la config, el CI define la URL de su BD efímera.                                                                                                                                                                                                                                                                                                                                                              |
| `npm audit fix --force` ante un ReDoS en `effect` (GHSA-7589-6fvf-x4pw, alta), dependencia de la CLI de Prisma | **Descartado**: bajaba Prisma de 7.10.1 a 6.12.0 (cambio incompatible). Se analizó: `@prisma/config` fija `effect@3.20.0`; el parche es 3.22.1 (mismo major); el runtime (`@prisma/client`, `adapter-pg`) no importa `effect`. Se agregó `"overrides": { "effect": "3.22.6" }` en `package.json` y se verificó que `validate`, `generate`, `migrate deploy` sobre una BD vacía y `migrate diff` siguen funcionando. **Quitar el override** cuando Prisma publique una versión con `effect` ≥ 3.22.1. |
| Escaneo de secretos con `gitleaks-action` en el CI                                                             | **Corregido tras fallar en el primer push**: la action escanea `primer_commit^..último` y el commit raíz no tiene padre, así que abortó sin escanear nada (0 bytes). Además, en pushes normales no revisa todo el historial. Se reemplazó por el binario de gitleaks con versión y checksum fijados, ejecutado sobre todo el historial. Se verificó en local: historial limpio, y un token falso en un repo temporal **sí** es detectado.                                                            |
| Mostrar `error.message` cuando un script falla                                                                 | **Ajustado**: los errores de consulta de Prisma pueden incluir los valores de la fila (correo, DNI). Los scripts muestran solo el código del error (`describeError`). Se probó con la BD apagada: `Error de base de datos (ECONNREFUSED)`.                                                                                                                                                                                                                                                           |
| `vitest.config.ts` con sintaxis ESM                                                                            | **Corregido**: Vite advertía que lo cargaba como CommonJS (el proyecto no es `"type": "module"`). Se renombró a `.mts` en vez de silenciar el aviso.                                                                                                                                                                                                                                                                                                                                                 |
| `new Date()` al validar la sesión dentro de un componente                                                      | **Corregido tras verlo en el log de** `next start`: con *Partial Prefetching*, `cookies()` puede resolverse durante un pre-render y Next marca la lectura de la hora. Se agregó `await io()` (lo que indica la documentación de la versión instalada), que además garantiza que la sesión se valide siempre en la petición real y nunca en un prefetch.                                                                                                                                              |
| Tomar la IP del cliente de `X-Forwarded-For` sin más                                                           | **Ajustado tras leer el código de Next**: Next solo pone la IP del socket si la cabecera no viene (`??=`), así que un cliente directo puede inventarla. Se toma el último valor (el que agrega un proxy inverso) y la limitación quedó escrita en la spec (§7) y en Seguridad.                                                                                                                                                                                                                       |
| Renovar la cookie de sesión dentro de `requireUser()`                                                          | **Descartado**: Next no permite escribir cookies mientras renderiza una página. La BD renueva la vigencia y el `proxy` renueva el `Max-Age` de la cookie solo en GET (en POST correría antes del logout y podría pisar el borrado de la cookie).                                                                                                                                                                                                                                                     |
| Pruebas que usaban las constantes del código (`MAX_MOBILE_PHONES`) | **Corregido tras una prueba de mutación**: al cambiar a propósito el máximo de móviles de 5 a 6, ninguna prueba falló, porque la prueba leía el mismo número del código. Ahora las pruebas escriben el valor de la spec (5, 80) y fallan si alguien cambia la constante. |
| Buscar con `contains` de Prisma tal cual | **Corregido tras fallar una prueba de integración**: Prisma no escapa `%` ni `_` en `LIKE`, así que buscar `_` devolvía todos los contactos. Se escapan antes de consultar (`lib/like-pattern.ts`). |
| Ordenar los móviles y correos por su id | **Corregido**: el id (UUID v7) no garantiza el orden dentro del mismo milisegundo, y el listado muestra el primero. Se agregó la columna `position`. |
| Leer las dimensiones de la foto con el límite de píxeles de sharp ya activo | **Corregido tras fallar una prueba**: una "bomba" PNG (1 MB, 20 000×20 000 px) se rechazaba, pero con "no se pudo leer la imagen" en vez de "supera 4000×4000 px". La cabecera se lee sin límite (no decodifica nada) para dar el mensaje correcto, y el límite queda como segundo candado al decodificar. |
| Leer y escribir las fotos con `fs` sin más | **Corregido tras un aviso del build**: Turbopack no sabía qué archivos se leían (la carpeta sale de `STORAGE_DIR`) e iba a copiar todo el proyecto al despliegue. Se marcó cada acceso con `turbopackIgnore`, como indica la documentación de Next; el build quedó sin avisos. |
| Registrar con `console.error` que no se pudo borrar una foto vieja | **Corregido por ESLint** (`no-console`): en vez de desactivar la regla, se creó `server/log.ts`, que solo acepta un nombre de evento y campos de texto (la clave UUID y el código de error), nunca objetos con datos personales. |
| Tomar el campo de foto vacío solo como archivo vacío | **Ampliado tras el recorrido de punta a punta**: el navegador envía `filename=""` (llega como archivo vacío), pero `fetch` de Node omite el nombre y llega como texto `""`, que se rechazaba. Las dos formas significan "sin foto"; se probó también con un cuerpo multipart armado como lo envía un navegador. |
| Distinguir "sin foto" (archivo vacío **sin nombre**) de un archivo vacío elegido por el usuario | **Corregido tras fallar Playwright**: con JavaScript activo **no se podía crear ni editar un contacto sin foto**. React reconstruye el campo vacío en el servidor con `new File(chunks, undefined)` y llega llamado `"undefined"`, que se tomaba como archivo elegido y vacío. Los recorridos anteriores enviaban formularios sin JavaScript y no lo veían. Ahora cualquier archivo de 0 bytes es "sin foto", y el formulario avisa "El archivo está vacío" y lo descarta antes de enviar. |
| Filtro «Todos» del buscador | **Corregido tras fallar Playwright**: el formulario `GET` envía `type=` vacío y el servidor respondía "Tipo inválido" en vez de buscar. **Elegir "Todos" con el botón Buscar no funcionaba**; los recorridos anteriores armaban la URL sin ese parámetro. Vacío ahora es lo mismo que no filtrar (prueba unitaria que falla sin el arreglo). |
| Dejar el límite de cuerpo de las Server Actions por defecto | **Corregido**: es 1 MB y cortaba fotos válidas de hasta 2 MB. Se fija en `next.config.ts` a partir de la misma constante de R9 (`PHOTO_MAX_BYTES` + margen para el texto). |
| Un solo móvil opcional para el usuario, en la columna `User.mobilePhone` (R16) | **Cambiado al implementarlo**: ante la pregunta de si se podía quitar el móvil, la regla pasó a hasta 2 móviles (principal y respaldo) y, desde el primero, siempre al menos uno. Se escribió primero en la spec y el modelo pasó a una tabla hija, porque con dos columnas la BD no puede impedir que dos usuarios compartan un número. |
| Nombre de la migración con la hora del sistema (lo que hace `prisma migrate dev`) | **Corregido**: la migración anterior tiene una fecha adelantada, así que la nueva habría quedado ordenada **antes** que ella. Se creó con `--create-only` y se le dio un nombre posterior antes de aplicarla. |
| Responder 404 a un contacto eliminado | **Aceptado como límite de Next**: la página se transmite dentro de `<Suspense>` (obligatorio con Cache Components), así que el estado ya salió como 200. Next muestra "No encontrado" y agrega `noindex`, como dice su documentación. Se verificó que no se filtra ningún dato del contacto. |

### Cómo verifiqué lo que generó

- **Documentación de la versión instalada**: Next 16 cambió APIs (p. ej. `middleware` → `proxy`).
El agente consultó la documentación incluida en `node_modules/next/dist/docs/` en lugar de su memoria.
- **Pruebas en negativo de las herramientas**: no basta con que el lint pase. Se creó un archivo
temporal que rompía a propósito cada regla (`any`, `catch {}` vacío, `console.log`, `!`,
`@ts-ignore`, `==`, `dangerouslySetInnerHTML`, índice sin comprobar) y se confirmó que
ESLint y TypeScript marcaban cada uno.
- **Restricciones de la BD probadas con SQL real** (en una transacción revertida): un DNI activo
duplicado, un DNI con letras, un correo en mayúsculas y un teléfono repetido son rechazados;
tras eliminar (soft delete) un contacto, su DNI se puede volver a usar.
- **Que Prisma no rompa lo hecho a mano**: Prisma no conoce el índice parcial, así que podría
intentar borrarlo en la siguiente migración. Se generó una migración de prueba sin cambios
y salió vacía.
- **Runtime, no solo compilación**: un script temporal comprobó que la app conecta, que con una
`DATABASE_URL` inválida no arranca (y el error no muestra el valor) y que importar la BD
desde un componente cliente falla por `server-only`.
- **CI**: lint, tipos, pruebas unitarias, build, escaneo de secretos, auditoría de dependencias y migraciones
aplicadas desde cero sobre un Postgres limpio, con verificación de que `schema.prisma` no
cambió sin su migración. Los workflows se validan en local con `actionlint`.
- **Usuarios**: pruebas unitarias del formato de correo, límites de la contraseña (9/10 y
128/129 caracteres, sin recortar espacios), hash argon2id con sal distinta en cada llamada, y
que el servicio nunca pasa la contraseña en claro al repositorio. Los scripts se probaron a mano
en cada camino: alta, correo duplicado, datos inválidos, sin argumentos, sin contraseña, BD
apagada, seed repetido (no duplica) y seed con `NODE_ENV=production` (se niega).
- **Login y sesión**: 17 comprobaciones contra `next start` con formularios sin JavaScript
(script fuera del repo): login correcto (303 + cookie `__Host-sesion` `HttpOnly`/`Secure`/
`SameSite=Lax`/30 días), página protegida, sesión que sobrevive a peticiones nuevas, `/login`
con sesión redirige, credenciales incorrectas y correo inexistente con el mismo mensaje, 10
fallos bloquean (incluso con la contraseña correcta) pero otra IP entra, POST desde otro
`Origin` rechazado, logout (cookie con `Max-Age=0`) y la cookie vieja ya no sirve. Tiempo de
respuesta con correo existente vs inexistente: 216 ms vs 204 ms (mediana de 8).
- **Pruebas de integración contra Postgres** (`npm run test:integration`): crear, validar,
renovar y vencer sesiones; logout; cascada al borrar usuario; correo duplicado y carrera de 5
altas simultáneas (gana exactamente una); `CHECK` de minúsculas. Se comprobó que **fallan con la
BD apagada** (una prueba aceptaba cualquier error y pasaba igual: se corrigió para exigir el
constraint exacto).
- **Contactos, reglas**: una prueba unitaria por regla (R1–R7, R13, R14) con casos límite (5/6
móviles, 80/81 caracteres, `+51` dentro del número, código de área 40/41/84/85, dígitos de ancho
completo, otros alfabetos). Se rompieron a propósito tres reglas para confirmar que las pruebas fallan.
- **Contactos, BD**: pruebas de integración de alta, edición (solo audita lo que cambió; sin cambios
no audita), eliminación lógica que libera el DNI, DNI duplicado al crear y al editar, 5 altas
simultáneas del mismo DNI (gana exactamente una), búsqueda (tildes, orden de palabras, ñ, correo,
DNI, móvil, fijo con `0`, comodines) y paginado.
- **Contactos, de punta a punta**: 38 comprobaciones contra `next start` con formularios sin
JavaScript (script fuera del repo): errores por campo sin perder lo escrito, alta, detalle,
duplicado, búsqueda, DNI enmascarado en el listado, edición, eliminación, acceso sin sesión o con
una cookie inventada (no crea nada) y el límite de 30 escrituras por minuto.
- **BD de pruebas aparte**: las pruebas de integración y los recorridos corren contra
`TEST_DATABASE_URL`, nunca contra la BD de desarrollo (antes dejaban contactos de prueba en ella).
`db:test:reset` y las pruebas se niegan a correr si la variable falta, si el nombre no termina en
`_test` o si es la misma BD que `DATABASE_URL` (probado con la variable ausente). Se comprobó
contando filas que la BD de desarrollo queda igual después de `npm run test:integration`.
- **Foto, reglas**: imágenes reales generadas con sharp: JPEG/PNG/WebP aceptados y convertidos a
WebP 160×160; EXIF con GPS y marca de cámara eliminados (ni el texto queda en el archivo); giro
según orientación EXIF (comprobado por el color de los píxeles); texto, GIF, SVG, TIFF y una
cabecera PNG con basura rechazados; JPEG truncado; 4000 px aceptado y 4001 rechazado; bomba de
descompresión; 2 MB exactos aceptados y un byte más rechazado. Disco: nombre UUID, sin temporales
sueltos, claves con `../` o `\` no leen fuera de la carpeta.
- **Foto, servicio y BD**: el archivo nuevo se borra si la BD rechaza el cambio o falla; el
anterior se borra solo después de confirmar; errores de foto y de texto se muestran juntos;
índice único de `photoKey`; la foto de un contacto eliminado deja de servirse.
- **Foto, de punta a punta**: 37 comprobaciones contra `next start` (script fuera del repo):
alta con foto, WebP 160×160 sin EXIF servido con `nosniff` y `private, no-cache`, 304 con ETag,
sin sesión o con cookie inventada no se entrega, no es accesible por rutas públicas, `../` → 404,
rechazos (texto con `.jpg`, SVG como PNG, 2 MB + 1, bomba) sin dejar archivos, reemplazar borra el
archivo anterior, editar solo texto la conserva (también con un cuerpo como el de un navegador),
quitar, y eliminar el contacto deja de servirla.
- **Mi cuenta, reglas y BD**: pruebas unitarias del esquema (máximo 2, mismo número dos veces,
formato R5), de la regla del mínimo y del servicio (contraseña incorrecta, bloqueo compartido con
el login, otra IP con su propio contador, correo igual al actual). De integración: el `CHECK` y los
índices únicos de `user_phones`, cambio de correo que cierra solo las demás sesiones, correo y
móvil de otro usuario, carreras (gana exactamente uno) y cambios simultáneos del mismo usuario. Se
quitó a propósito el bloqueo de la fila del usuario y la prueba de cambios simultáneos falló
(chocaban por la posición): la prueba sí vigila ese bloqueo.
- **Mi cuenta, de punta a punta**: 16 comprobaciones contra `next start` sobre la BD de pruebas
(script fuera del repo, formularios sin JavaScript): sin sesión redirige, guardar un móvil, vaciar
los dos (`MOVIL_REQUERIDO`), vaciar el principal deja al respaldo como principal, número repetido,
contraseña incorrecta, y cambio de correo que deja abierta la sesión actual y cierra la otra
(confirmado en la BD: queda una sola sesión). Con una cookie que ya no es válida, la página responde
200 con el armazón y redirige a `/login` dentro del stream, sin mostrar datos (igual que `/contacts`,
por el prerender parcial).
- **Pruebas end-to-end en navegador** (`npm run test:e2e`, Playwright con Chromium): 8 pruebas contra
el build de producción y la BD de pruebas, con JavaScript activo (lo que los recorridos anteriores no
cubrían). Sin sesión, las pantallas protegidas llevan al login; credenciales incorrectas; la cookie
`__Host-sesion` (`HttpOnly`, `Secure`, `SameSite=Lax`, 30 días) sobrevive a recargar y a un navegador
nuevo; cerrar sesión borra la cookie y la vieja ya no sirve. CRUD completo con error de DNI (foco en
el campo, datos conservados), búsqueda sin tildes, DNI enmascarado y DNI duplicado. Foto real generada
con sharp: se sirve como WebP 160×160 y deja de servirse (404) al quitarla. Mi cuenta, cada prueba con
un usuario propio creado con `user:create`: mínimo de un móvil, respaldo que pasa a principal, número
repetido, y cambio de correo que cierra la sesión del otro "dispositivo". Encontraron **dos errores
reales** (foto con JavaScript y filtro «Todos», ver la tabla de correcciones). Sin reintentos: se
corrieron 3 veces seguidas (24 de 24) para descartar pruebas inestables.

---

## Commits y Git

- **Un cambio por commit**, en español y con prefijo convencional (`feat:`, `fix:`, `docs:`, `test:`,
  `refactor:`, `chore:`, `ci:`). El mensaje cita la regla que implementa, p. ej. "(R9, R10)".
- **La spec va primero**: las reglas se escriben en un commit `docs(spec)` antes del código que las
  implementa (p. ej. `835fe9d` antes de `8b2ac77`, para R16).
- **Cada regla de negocio trae sus pruebas en el mismo commit.**
- **Nada se sube sin revisar el diff**: el agente propone el commit y yo lo apruebo.
- **El historial no se reescribe** (`--amend`, `rebase`, `push --force`): los errores quedan a la vista
  y se corrigen con otro commit. El CI falló tres veces en `master`: el escaneo de secretos del primer
  push (corregido en `4637217`), una dependencia vulnerable (`ce02fb0`) y una prueba demasiado lenta
  para el runner (`85b9058`).
- **Commits directos a `master`**, porque trabajé solo; el único pull request es de Dependabot. En un
  equipo usaría ramas con revisión y `master` protegida.

---

## Lo que agregué por mi cuenta

- **"Mi cuenta" (R16)**: cambiar el correo con la contraseña actual, lo que cierra las demás sesiones, y
  hasta 2 móviles por usuario.
- **Auditoría (R12)**: quién creó, editó o eliminó cada contacto, y qué cambió.
- **Búsqueda sin tildes**, en cualquier orden y con ñ como n.
- **Fotos tratadas como archivos hostiles (R9)**: tipo por *magic bytes*, rechazo de bombas de
  descompresión sin decodificarlas, y re-codificación que elimina los metadatos (incluido el GPS).
- **Límites de uso**: bloqueo tras 10 intentos de login fallidos y 30 escrituras por minuto por usuario.
- **CI con 7 jobs** (calidad, unitarias, integración, e2e, migraciones, secretos y dependencias), más
  CodeQL y Dependabot. Las Actions están fijadas por SHA y con permisos mínimos.
- **Pruebas end-to-end en un navegador real**, que encontraron dos errores que las demás no veían.
- **Pruebas de mutación hechas a mano**: rompí reglas a propósito para confirmar que las pruebas fallan.

---

## Qué mejoraría con más tiempo

- Roles y permisos (p. ej. solo un administrador elimina contactos).
- Recuperación de contraseña por correo.
- Restaurar contactos eliminados desde la interfaz (la regla ya está definida en R15; falta la pantalla).
- Más países en el desplegable de prefijos, cada uno con sus reglas de número.
- Rate limit en un almacén compartido (Redis) si la app corre en más de una instancia.
- "Cerrar sesión en todos los dispositivos" (las sesiones ya están en la BD por usuario).
- Importar contactos desde las hojas de cálculo existentes, con detección de duplicados por DNI.
- Índices de texto (`pg_trgm`) si los contactos llegan a decenas de miles: hoy la búsqueda recorre la tabla.
- Avisar si otra persona editó el contacto mientras lo editabas (hoy gana el último en guardar;
  la auditoría registra ambos cambios).
- Fotos en un almacenamiento de objetos (S3 o similar) si la app corre en más de una instancia, y
  una tarea que borre archivos huérfanos (si el servidor se cae entre guardar el archivo y la BD).
- Una página propia para una foto de más de ~2,25 MB enviada **sin JavaScript**: Next corta el
  envío antes de leerlo y se ve el error genérico. Con JavaScript el formulario la descarta antes
  de enviar.
