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
5. Después de cada cambio: `npm run lint`, `npx tsc --noEmit` y `npm test` deben pasar.

## Reglas de código

- Validación: un solo esquema **zod** por entidad en `src/lib/validation/`, usado en el
  servidor (obligatorio) y en el cliente (opcional, solo UX). Nunca confíes en el cliente.
- Acceso a datos solo desde `src/server/` (nunca importar Prisma en componentes cliente).
- Cada Server Action y cada Route Handler empieza llamando a `requireUser()`.
  El `proxy`/middleware NO es la única barrera de seguridad.
- Prohibido: `dangerouslySetInnerHTML`, `$queryRawUnsafe`, SQL concatenado, `any` sin
  justificación, secretos en el código, `console.log` con datos personales.
- Archivos subidos: fuera de `public/`, nombre UUID, servidos por ruta autenticada.
- Errores de usuario en español y sin filtrar detalles internos (stack, SQL).

## Comandos

```bash
docker compose up -d       # PostgreSQL
npm run dev                # desarrollo
npm test                   # pruebas
npx prisma migrate dev     # migraciones
```
