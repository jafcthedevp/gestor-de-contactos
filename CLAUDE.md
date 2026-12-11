# CLAUDE.md — instrucciones para el agente

@AGENTS.md

## Contexto

Gestor de contactos (clientes y proveedores) para una pequeña empresa peruana.
Monolito Next.js 16 (App Router) + Prisma + PostgreSQL.
**La fuente de verdad es `docs/spec.md`.** Si una tarea contradice la spec o la spec no
cubre un caso, detente y pregunta; no inventes reglas de negocio.

## Cómo trabajar

1. Antes de implementar algo, cita la regla de la spec que implementas (p. ej. "R5").
2. Cambios pequeños: una funcionalidad por commit, mensaje en español con prefijo
   convencional (`feat:`, `fix:`, `docs:`, `chore:`, `test:`, `refactor:`).
3. No hagas commit sin que el humano haya revisado el diff. Nunca reescribas el historial
   (`--amend`, `rebase`, `push --force`) sobre commits ya hechos.
4. Toda regla de negocio lleva su prueba unitaria (Vitest) en el mismo commit.
5. Después de cada cambio: `npm run check` (lint + typecheck + tests) debe pasar.

## Arquitectura

Sigue `docs/architecture.md`: monolito modular por features con capas
`app → features/<x>/{actions,queries,service,repository,schema} → server/, lib/`.

- Validación: un esquema **zod** por entidad en `features/<x>/schema.ts`, usado en el servidor
  (obligatorio) y en el cliente (opcional, solo UX). Nunca confíes en el cliente.
- Prisma solo en `repository.ts` y `src/server/`. Todo archivo de `server/`, `service.ts`,
  `repository.ts` y `queries.ts` empieza con `import "server-only"`.
- Cada Server Action, Route Handler y query empieza con `requireUser()`.
  `src/proxy.ts` es solo un chequeo optimista, NO la barrera de seguridad.
- Archivos subidos: fuera de `public/`, nombre UUID, servidos por ruta autenticada.

## Tipado — siempre

- TypeScript `strict` + `noUncheckedIndexedAccess`. Prohibido `any`, `@ts-ignore`,
  `@ts-expect-error` sin explicación, y `!` (non-null assertion) para callar al compilador.
- Todo dato externo (formularios, query params, `process.env`, JSON, archivos) entra como
  `unknown` y se convierte en tipo **solo** pasando por un esquema zod.
- Los tipos se derivan, no se duplican: `z.infer<typeof schema>` para entradas y tipos de Prisma
  para la BD. Lo que va a la UI es un DTO explícito en `dto.ts` (nunca la fila completa de Prisma).
- Funciones exportadas de `server/`, `service.ts` y `repository.ts` con tipo de retorno explícito.
- Errores de negocio como `Result<T>` con `code` de una unión literal (`"DNI_DUPLICADO" | ...`),
  no como `string` libre.

## Nada hardcodeado

- Configuración (URLs, rutas de almacenamiento, límites de tamaño, rate limit, duración de sesión)
  sale de `src/server/env.ts`, que valida `process.env` con zod y **falla al arrancar** si falta
  algo. Toda variable nueva se agrega también a `.env.example` con un valor de ejemplo no real.
- Constantes de negocio (máx. 5 teléfonos, 2 MB, 8 dígitos de DNI…) viven en un solo lugar
  (`schema.ts` o `lib/`) con nombre, y se citan con su regla (`// R4`). Nada de números mágicos.
- Nada de credenciales, usuarios de prueba ni datos personales reales en el código: el usuario
  de prueba sale de variables de entorno en el seed.

## Si algo falla

- **Arregla la causa, no el síntoma.** Prohibido hacer pasar un test, el lint, el typecheck o el
  build hardcodeando el valor esperado, borrando/saltando el test (`.skip`, `.only`),
  desactivando la regla de ESLint, bajando la configuración de TypeScript o agregando `any`.
- Si no encuentras la causa en dos intentos, **detente y explica** qué falló, qué probaste y qué
  sospechas. No sigas improvisando cambios.
- No silencies errores: nada de `catch {}` vacío ni `catch` que devuelva un valor inventado.
  Errores esperados → `Result`; inesperados → se lanzan, se registran sin datos personales y el
  usuario ve un mensaje genérico con un id de referencia.
- Si un fallo revela que la spec está mal o incompleta, propón el cambio a `docs/spec.md`
  en vez de "parchar" el código.

## Prohibido

`dangerouslySetInnerHTML`, `$queryRawUnsafe` / `$executeRawUnsafe`, SQL concatenado, secretos en
el código, `console.log` con datos personales (DNI, teléfono, correo), mensajes de error que
filtren stack o SQL al usuario.

## CI

`.github/workflows/ci.yml` debe pasar antes de dar algo por terminado. Cuando agregues una
herramienta nueva (tests, Prisma, Playwright), agrega su job en el mismo commit.

## Comandos

```bash
docker compose up -d       # PostgreSQL
npm run dev                # desarrollo
npm test                   # pruebas unitarias
npm run db:test:reset      # recrea la BD de pruebas (TEST_DATABASE_URL), nunca la de desarrollo
npm run test:integration   # pruebas contra la BD de pruebas
npx prisma migrate dev     # migraciones
```
