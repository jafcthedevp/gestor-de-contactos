# Arquitectura

> Qué estructura seguimos, por qué, y qué descartamos. Complementa a `docs/spec.md`
> (qué hace el sistema); este archivo dice **cómo** está organizado.

## 1. Estilo: monolito modular por *features* con capas

Un solo proyecto Next.js (pantallas + servidor) y una base PostgreSQL. Dentro, el código se
agrupa **por funcionalidad** (`contacts`, `auth`) y cada funcionalidad tiene las mismas capas.

```
Navegador
   │  cookie de sesión
   ▼
src/proxy.ts ─────────── chequeo optimista: sin cookie → redirige a /login
   │                     (NO es la barrera de seguridad; ver docs de Next 16)
   ▼
app/ (página o Server Action)
   │  1. requireUser()        ← valida la sesión contra la BD (barrera real)
   │  2. rateLimit(user)      ← solo en escrituras
   │  3. schema.parse(input)  ← zod, reglas R1–R16
   ▼
features/<x>/service.ts ──── casos de uso: reglas que necesitan BD (DNI duplicado,
   │                         auditoría, foto) — devuelve Result<T>
   ▼
features/<x>/repository.ts ─ único lugar con Prisma; devuelve DTOs, no filas crudas
   ▼
PostgreSQL (restricciones: UNIQUE parcial de DNI, FKs, NOT NULL)
```

### Por qué así

- **Capas** → cada cosa tiene un solo lugar: validar está en `schema.ts`, las reglas en
  `service.ts`, el SQL en `repository.ts`. En la entrevista se puede señalar dónde vive cada regla.
- **Por feature** → todo lo de contactos está junto; no hay que saltar entre carpetas gigantes
  `controllers/`, `models/`, `services/`.
- **Data Access Layer** → es lo que recomienda la propia documentación de Next 16
  (`node_modules/next/dist/docs/app/guides/data-security.md`): solo servidor, autoriza, devuelve DTOs.

### Qué descartamos

| Alternativa | Por qué no |
| --- | --- |
| Hexagonal completa (puertos + adaptadores, interfaces por repositorio) | Con una sola BD y una sola implementación por puerto, las interfaces agregan indirección sin beneficio en 72 h. Tomamos la idea útil (el dominio no depende de Prisma: `schema.ts` y `lib/` son puros) sin la ceremonia. |
| API REST separada + SPA | El enunciado pide monolito; duplicaría auth, CORS y despliegue. |
| Lógica directamente en los componentes | Next lo permite, pero mezcla autorización, SQL y UI; difícil de testear y auditar. |
| NextAuth/Auth.js | Funciona, pero oculta justo lo que se evalúa (sesión persistente). Una sesión en BD propia son ~80 líneas que se pueden explicar línea por línea. |

## 2. Estructura de carpetas

```
src/
├── app/                        # Rutas. Delgado: arma la página y llama a features/
│   ├── login/
│   ├── (app)/                  # pantallas con sesión: encabezado común (no es la barrera)
│   │   ├── contacts/           # listado, new, [id], [id]/edit
│   │   └── account/            # "Mi cuenta" (R16): correo y móviles del usuario
│   ├── api/photos/[key]/       # sirve fotos SOLO con sesión y solo de contactos activos (R9)
│   ├── page.tsx                # / → /contacts
│   ├── not-found.tsx
│   ├── error.tsx               # error inesperado → mensaje genérico con id de referencia
│   └── layout.tsx
├── features/
│   ├── auth/
│   │   ├── actions.ts          # login / logout (Server Actions)
│   │   ├── service.ts · schema.ts · repository.ts
│   │   └── components/
│   ├── users/                  # alta de usuarios (la usan el script y el seed)
│   │   ├── schema.ts · service.ts · repository.ts · dto.ts
│   │   └── *.test.ts · user-phones.int.test.ts   # restricciones de user_phones (R16)
│   ├── account/                # "Mi cuenta" (R16): la cuenta del usuario con sesión
│   │   ├── actions.ts          # cambiar correo / móviles (requireSession → límite → servicio)
│   │   ├── queries.ts          # la propia cuenta (requireUser → servicio)
│   │   ├── service.ts          # contraseña con el contador del login, Result por código
│   │   ├── repository.ts       # correo + cierre de las demás sesiones; móviles con la fila bloqueada
│   │   ├── schema.ts           # zod: correo, 0–2 móviles sin repetir; mínimo como función pura
│   │   ├── form-data.ts        # filas fijas de móvil ↔ entrada del esquema
│   │   ├── dto.ts · paths.ts
│   │   ├── components/
│   │   └── *.test.ts · repository.int.test.ts
│   └── contacts/
│       ├── actions.ts          # crear / editar / eliminar (requireUser → límite → servicio)
│       ├── queries.ts          # lecturas para Server Components (requireUser → servicio)
│       ├── service.ts          # zod + searchName + llamadas al repositorio → Result
│       ├── repository.ts       # Prisma: transacciones, auditoría (R12), búsqueda (§5)
│       ├── schema.ts           # zod: R1–R7, R13, R14 (puro, usable en cliente)
│       ├── form-data.ts        # FormData ↔ entrada del esquema / valores del formulario
│       ├── audit-diff.ts       # qué cambió (R12), puro
│       ├── dto.ts · paths.ts
│       ├── components/
│       └── *.test.ts · repository.int.test.ts
├── server/                     # transversal, solo servidor (import 'server-only')
│   ├── db.ts                   # PrismaClient único
│   ├── env.ts                  # variables de entorno validadas con zod
│   ├── session.ts              # cookie + requireUser()/requireSession()/getCurrentUser() (usa Next)
│   ├── session-store.ts        # sesiones en la BD: crear, validar, renovar, borrar (sin Next)
│   ├── session-config.ts       # duración y cookie desde env.ts (lo usa también el proxy)
│   ├── password.ts             # argon2id
│   ├── rate-limit.ts           # login (email+IP) y escrituras por usuario (spec §7)
│   ├── prisma-errors.ts        # qué índice único se violó (DNI vs. otros)
│   ├── photo-processing.ts     # R9: magic bytes, dimensiones, re-codificación con sharp
│   ├── file-storage.ts         # fotos en disco: nombre UUID, escritura atómica (probado con carpeta temporal)
│   ├── storage.ts              # la instancia de la app, en STORAGE_DIR (fuera de public/, lo exige env.ts)
│   └── log.ts                  # errores que no interrumpen al usuario, sin datos personales
├── lib/                        # puro: sin BD, sin Next, 100 % testeable
│   ├── result.ts · field-errors.ts   # Result<T, E> y errores de zod por campo
│   ├── text.ts                 # espacios, separadores de dígitos, quitar tildes
│   ├── person-name.ts          # R1
│   ├── dni.ts                  # R2 y DNI enmascarado
│   ├── peru-phone.ts           # R5 (móvil) y R14 (fijo), formatos para mostrar
│   ├── mobile-phone-schema.ts  # R5 en zod: lo usan contactos (R4) y la cuenta (R16)
│   ├── list-duplicates.ts      # R7 / R16: marcar valores repetidos en una lista
│   ├── email.ts · user-fields.ts     # correo (R6, spec §6), contraseña y nombre de usuario
│   ├── contact-search.ts       # searchName y criterios de búsqueda (spec §5)
│   ├── like-pattern.ts         # escapar % y _ (Prisma no lo hace en `contains`)
│   ├── session-token.ts · session-policy.ts · session-cookie.ts
│   ├── failure-limiter.ts      # intentos por clave en una ventana (reloj inyectado)
│   ├── login-attempt-key.ts    # clave correo + IP, compartida por el login y el cambio de correo
│   ├── client-ip.ts            # IP desde X-Forwarded-For
│   ├── format.ts               # fechas en hora de Perú
│   ├── photo.ts                # R9: 2 MB, 4000 px, 160 px, formato de la clave (lo usa next.config.ts)
│   ├── image-signature.ts      # magic bytes (R9)
│   └── path-inside.ts          # ¿una carpeta está dentro de otra? (STORAGE_DIR vs. public/)
├── components/ui/              # Button, TextField, Avatar, FormAlert, FormNotice (sin lógica de negocio)
└── proxy.ts
prisma/
├── schema.prisma
├── migrations/                 # incluye SQL del índice único parcial de DNI
└── seed.ts                     # usuario de prueba
scripts/create-user.ts          # npm run user:create
scripts/reset-test-db.ts        # npm run db:test:reset (BD de pruebas; salvaguardas en scripts/lib/test-database.ts)
e2e/                            # Playwright (npm run test:e2e): auth, contacts y account .spec.ts
e2e/support/                    # datos aleatorios, usuario propio por prueba, login y buscadores de lo visible
playwright.config.ts            # build de producción en el puerto 3100 contra la BD de pruebas
```

### Reglas de dependencia (se hacen cumplir con ESLint + `server-only`)

```
app  →  features  →  server, lib
components/ui  →  lib   (nunca server)
lib  →  (nada del proyecto)
```

- Un componente cliente (`"use client"`) nunca importa `server/` ni `repository.ts`.
- Una feature no importa archivos internos de otra feature.

## 3. Manejo de errores

Dos tipos de error, tratados distinto:

| Tipo | Ejemplos | Cómo se maneja |
| --- | --- | --- |
| **Esperado** (de negocio) | validación, DNI duplicado (Prisma `P2002`), no encontrado, rate limit | Se devuelve `Result` tipado: `{ ok: false, error: { code, message, fieldErrors? } }`. La UI muestra el mensaje en el campo. No es una excepción. |
| **Inesperado** | BD caída, bug, disco lleno | Se lanza; se registra en el log **sin datos personales** con un id de referencia; el usuario ve "Ocurrió un error (ref. abc123)" vía `error.tsx`. Nunca se muestra stack ni SQL. |

Nunca se "traga" un error (`catch {}` vacío) ni se reemplaza por un valor inventado.

## 4. Diseño de interfaz

- Tailwind + componentes propios mínimos en `components/ui/` (sin librería de componentes
  pesada: cada componente se puede explicar).
- Pantallas: login · listado con buscador y filtro de tipo · detalle · formulario (crear/editar) ·
  Mi cuenta (correo y móviles del usuario, R16).
- Formularios accesibles: `<label>` en cada campo, errores asociados con `aria-describedby`,
  foco al primer error, funcionan sin JavaScript (Server Actions + `<form>`).
- Móviles: desplegable de prefijo (`+51`) + número (R5). Fijo: un campo opcional aparte (R14). Avatar con inicial cuando no hay foto (R10).
- Responsive: el listado pasa de tabla a tarjetas en móvil.

## 5. Integración continua (GitHub Actions)

`.github/workflows/ci.yml`, en cada push y pull request a `master`:

| Job | Qué verifica | Estado |
| --- | --- | --- |
| `quality` | `npm ci` → ESLint → typecheck (`next typegen && tsc --noEmit`) → `next build` | ✅ activo |
| `secrets` | gitleaks (binario con versión y checksum fijados) sobre **todo** el historial en cada push | ✅ activo |
| `audit` | `npm audit --omit=dev --audit-level=high` | ✅ activo |
| `migrations` | Postgres 17 de servicio: `prisma migrate deploy` desde cero + `migrate diff --exit-code` (falla si `schema.prisma` cambió sin migración) | ✅ activo |
| `test` | Vitest: reglas puras (`lib/`, `schema.ts`), hash de contraseñas y servicios con el repositorio simulado | ✅ activo |
| `integration` | `npm run db:test:reset` (crea la BD de pruebas desde cero y prueba ese script) y Vitest contra ella (`*.int.test.ts`): sesiones (crear, renovar, vencer, logout), contactos (alta, edición, eliminación lógica, auditoría, búsqueda, paginado), cuenta del usuario (móviles únicos entre usuarios, mínimo con la fila bloqueada, cambio de correo que cierra las demás sesiones), índices únicos y `CHECK` de la BD | ✅ activo |
| `e2e` | `npm run db:test:reset` → Playwright (Chromium) contra el build de producción y la BD de pruebas: acceso sin sesión bloqueado, credenciales incorrectas, sesión que sobrevive a recargar y a cerrar el navegador, logout que invalida la cookie, CRUD de contactos con validación y búsqueda, DNI duplicado, foto (subir, quitar, archivo vacío) y Mi cuenta (móviles, cambio de correo que cierra la otra sesión). Sube el informe con trazas si falla | ✅ activo |

Además: `codeql.yml` (análisis estático de seguridad, gratis en repos públicos) y Dependabot
para npm y para las propias Actions.

**Buenas prácticas aplicadas**: permisos mínimos (`contents: read`), Actions fijadas por SHA
(evita que una etiqueta movida inyecte código), `concurrency` para cancelar ejecuciones viejas,
caché de npm, versión de Node desde `.nvmrc` (la misma en local y CI).

**Decisión**: el pipeline crece junto con el código. Un job que llama a `npm test` sin tests
tendría que usar `--passWithNoTests`, es decir, pasaría sin verificar nada.
