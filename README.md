# Gestor de contactos

[![CI](https://github.com/jafcthedevp/gestor-de-contactos/actions/workflows/ci.yml/badge.svg?branch=master)](https://github.com/jafcthedevp/gestor-de-contactos/actions/workflows/ci.yml)
[![CodeQL](https://github.com/jafcthedevp/gestor-de-contactos/actions/workflows/codeql.yml/badge.svg?branch=master)](https://github.com/jafcthedevp/gestor-de-contactos/actions/workflows/codeql.yml)

Sistema web para que una pequeña empresa gestione sus **clientes y proveedores** en lugar de
hojas de cálculo: sin datos perdidos, sin contactos duplicados y solo para usuarios autorizados.

> **Estado: en desarrollo.** Este README se actualiza en cada etapa. Lo marcado con ⏳ todavía
> no existe en el código; no se documenta como hecho algo que no lo está.

| Documento | Contenido |
| --- | --- |
| [`docs/spec.md`](docs/spec.md) | **Fuente de verdad**: reglas de negocio R1–R15, modelo de datos, sesión, amenazas |
| [`docs/architecture.md`](docs/architecture.md) | Estructura de carpetas, capas, manejo de errores, CI |
| [`CLAUDE.md`](CLAUDE.md) / [`AGENTS.md`](AGENTS.md) | Instrucciones y reglas con las que trabajó el agente de IA |

---

## Avance

- [x] Especificación y reglas de negocio
- [x] Esqueleto Next.js 16 + TypeScript estricto + reglas de ESLint
- [x] CI en GitHub Actions (lint, tipos, build, secretos, dependencias, CodeQL)
- [x] Base de datos: PostgreSQL 17 en Docker + Prisma 7 + migración inicial (con índice parcial de DNI)
- [x] Usuarios: contraseñas con argon2id, script de creación y usuario de prueba (+ Vitest en CI)
- [ ] ⏳ Login con sesión persistente y logout
- [ ] ⏳ Validaciones (zod) con pruebas unitarias
- [ ] ⏳ CRUD de contactos con foto
- [ ] ⏳ Búsqueda y paginado
- [ ] ⏳ Pruebas end-to-end (Playwright)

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
```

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

### Comandos de base de datos

| Comando | Qué hace |
| --- | --- |
| `npm run db:deploy` | Aplica las migraciones pendientes (no crea migraciones nuevas) |
| `npm run db:migrate` | Desarrollo: crea una migración a partir de cambios en `schema.prisma` y la aplica |
| `docker compose down` | Detiene Postgres (los datos quedan en el volumen `pgdata`) |
| `docker compose down -v` | Detiene Postgres **y borra todos los datos** |

### Comandos de verificación

| Comando | Qué hace |
| --- | --- |
| `npm run lint` | ESLint sin advertencias permitidas |
| `npm run typecheck` | Genera tipos de rutas de Next y ejecuta `tsc --noEmit` |
| `npm test` | Pruebas unitarias (Vitest) |
| `npm run check` | Los tres anteriores (lo mismo que exige el CI) |
| `npm run build` | Build de producción |

---

## Reglas de negocio

Todas se validan **en el servidor**; la pantalla solo repite la validación para dar feedback
rápido. Detalle completo en [`docs/spec.md`](docs/spec.md#4-reglas-de-negocio).

| # | Regla | Por qué |
| --- | --- | --- |
| R1 | Nombres y apellidos obligatorios, 2–80 caracteres, solo letras (con tildes y ñ), espacios, apóstrofo y guion | Evita basura y duplicados por espacios |
| R2 | DNI de exactamente 8 dígitos | Formato del DNI peruano |
| R3 | **No hay dos contactos activos con el mismo DNI**, garantizado por un índice único en la BD | Es el problema principal (duplicados); validar solo en la app tiene condición de carrera |
| R4 | De 1 a 5 teléfonos móviles | El caso pide "uno o más"; el tope evita abuso |
| R5 | Móvil = prefijo de país (desplegable, hoy solo `+51`) + número de 9 dígitos que empieza en 9; se guarda en E.164 | El desplegable elimina la ambigüedad de "¿ya trae el 51?"; E.164 permite detectar repetidos |
| R6 | De 1 a 5 correos válidos, guardados en minúsculas | Evita duplicados por mayúsculas |
| R7 | Sin teléfonos ni correos repetidos dentro de un contacto | Datos limpios |
| R8 | Un contacto nunca queda sin medio de contacto (lo garantizan R4 y R6) | Responde a la pregunta del enunciado |
| R9 | Foto JPEG/PNG/WebP, máx. 2 MB; tipo verificado por *magic bytes*; se re-codifica a WebP sin metadatos | Archivos disfrazados y fuga de GPS/EXIF |
| R10 | Foto **opcional**; sin foto se muestra un avatar con la inicial | No bloquear el alta por no tener foto |
| R11 | Eliminar es lógico (*soft delete*); libera el DNI | "Se pierden datos": se puede recuperar y auditar |
| R12 | Toda creación, edición y eliminación queda en un registro de auditoría | Saber quién cambió qué |
| R13 | Tipo obligatorio: Cliente o Proveedor | El caso habla de ambos |
| R14 | Teléfono fijo opcional (uno), formato peruano: Lima `01` + 7 dígitos, provincias `0` + código 41–84 + 6 dígitos | Muchos proveedores tienen central fija; campo aparte = regla simple |
| R15 | Restaurar un eliminado solo si ningún contacto activo usa su DNI | R11 libera el DNI; restaurar sin esta regla rompería R3 |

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
    User ||--o{ AuditLog : registra
    Contact ||--|{ ContactPhone : "1..5 móviles"
    Contact ||--|{ ContactEmail : "1..5 correos"
    Contact ||--o{ AuditLog : "historial"
    Contact {
        string type "CLIENTE | PROVEEDOR"
        string firstNames
        string lastNames
        string dni "único entre activos"
        string landlinePhone "opcional, E.164"
        string photoKey "opcional"
        datetime deletedAt "soft delete"
    }
```

- Móviles y correos en tablas hijas porque son "uno o más".
- El fijo es una columna porque es 0 o 1: la BD garantiza el máximo sin código extra.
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
4. Expiración deslizante: si quedan menos de 15 días, se renueva al usarla.
5. Cerrar sesión borra la fila y la cookie.

### Seguridad

| Riesgo | Qué hicimos |
| --- | --- |
| Contraseñas filtradas | Hash **argon2id**; mensaje de error genérico al fallar el login |
| Fuerza bruta | 10 intentos fallidos por email + IP → bloqueo de 15 min (se bloquea la pareja, no la cuenta) |
| Páginas sin protección | La sesión se valida en el servidor en cada página y acción (el `proxy` de Next es solo un primer filtro) |
| Archivos maliciosos | Tipo por *magic bytes*, límite de tamaño, re-codificación, nombre aleatorio, guardados **fuera de `public/`** y servidos solo con sesión |
| Datos personales | Fotos privadas, DNI enmascarado en el listado, nada de datos personales en logs |
| Uso abusivo | 30 escrituras por minuto por usuario |
| Claves en el repo | `.env` ignorado, `.env.example` sin valores reales, gitleaks en CI sobre todo el historial |
| Dependencias vulnerables | `npm audit` en CI, Dependabot, CodeQL |

---

## Cómo trabajé con la IA

**Agente**: Claude Code (Claude Opus), guiado por [`CLAUDE.md`](CLAUDE.md) y por la spec.

**Método**: primero la spec, después el código. Las reglas de negocio se escriben en
`docs/spec.md` y se revisan **antes** de implementar; el agente debe citar la regla que
implementa (p. ej. "R5") y detenerse si algo no está definido. Cada etapa se revisa como diff
antes del commit.

### Qué propuso la IA que corregí o descarté

| Propuesta | Qué pasó |
| --- | --- |
| `create-next-app` generó un `.gitignore` con `.env*` | **Corregido**: también ignoraba `.env.example`, que debe subirse. Se agregó la excepción y se verificó con `git check-ignore`. |
| Foto obligatoria al crear el contacto (R10) | **Cambiado**: foto opcional con avatar de inicial, para no bloquear el alta. |
| Teléfono en un solo campo, aceptando `+51`/`51` dentro del número (R5) | **Cambiado**: el prefijo va en un desplegable y el número nunca se re-interpreta; el fijo pasó a un campo propio (R14). Elimina la ambigüedad de si el número ya trae el código de país. |
| Usar NextAuth / arquitectura hexagonal completa | **Descartado**: ocultan o complican justo lo que hay que poder explicar. |
| Instalar Prisma con `npm install prisma` | **Corregido**: el tag `latest` de npm apuntaba a `8.0.0-rc.42`, una versión candidata. Se fijó la última estable, **7.10.1**. |
| `prisma init` generó `url: process.env["DATABASE_URL"]` | **Corregido**: con la variable vacía pasaba en silencio. Se usa `env("DATABASE_URL")`, que falla con un mensaje claro (lo que recomienda la propia documentación de v7). |
| `prisma init` agregó ~80 archivos de "skills" para agentes (`.agents/skills/`) | **Descartado**: se ejecutó `init` en una carpeta temporal y solo se copió lo necesario. No se meten instrucciones de terceros en lo que lee el agente; se usaron solo como documentación de la versión instalada. |
| Generar el cliente de Prisma en `postinstall` | **Ajustado**: se comprobó que, sin `DATABASE_URL`, `npm ci` falla. En lugar de relajar la config, el CI define la URL de su BD efímera. |
| `npm audit fix --force` ante un ReDoS en `effect` (GHSA-7589-6fvf-x4pw, alta), dependencia de la CLI de Prisma | **Descartado**: bajaba Prisma de 7.10.1 a 6.12.0 (cambio incompatible). Se analizó: `@prisma/config` fija `effect@3.20.0`; el parche es 3.22.1 (mismo major); el runtime (`@prisma/client`, `adapter-pg`) no importa `effect`. Se agregó `"overrides": { "effect": "3.22.6" }` en `package.json` y se verificó que `validate`, `generate`, `migrate deploy` sobre una BD vacía y `migrate diff` siguen funcionando. **Quitar el override** cuando Prisma publique una versión con `effect` ≥ 3.22.1. |
| Escaneo de secretos con `gitleaks-action` en el CI | **Corregido tras fallar en el primer push**: la action escanea `primer_commit^..último` y el commit raíz no tiene padre, así que abortó sin escanear nada (0 bytes). Además, en pushes normales no revisa todo el historial. Se reemplazó por el binario de gitleaks con versión y checksum fijados, ejecutado sobre todo el historial. Se verificó en local: historial limpio, y un token falso en un repo temporal **sí** es detectado. |
| Mostrar `error.message` cuando un script falla | **Ajustado**: los errores de consulta de Prisma pueden incluir los valores de la fila (correo, DNI). Los scripts muestran solo el código del error (`describeError`). Se probó con la BD apagada: `Error de base de datos (ECONNREFUSED)`. |
| `vitest.config.ts` con sintaxis ESM | **Corregido**: Vite advertía que lo cargaba como CommonJS (el proyecto no es `"type": "module"`). Se renombró a `.mts` en vez de silenciar el aviso. |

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
- ⏳ Pruebas de integración contra Postgres y e2e.

---

## Qué mejoraría con más tiempo

*(Lista inicial; se completa al cerrar el proyecto.)*

- Roles y permisos (p. ej. solo un administrador elimina contactos).
- Recuperación de contraseña por correo.
- Restaurar contactos eliminados desde la interfaz (la regla ya está definida en R15; falta la pantalla).
- Más países en el desplegable de prefijos, cada uno con sus reglas de número.
- Rate limit en un almacén compartido (Redis) si la app corre en más de una instancia.
- Importar contactos desde las hojas de cálculo existentes, con detección de duplicados por DNI.
