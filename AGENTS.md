# AGENTS.md

Fuente única para agentes (Claude Code, Cursor, Devin). `CLAUDE.md` solo importa este archivo. Acá va lo que no se ve en el código. Arquitectura, rutas, env vars (nombres) y columnas: `docs/contexto-agente.md`, a demanda.

## Cómo se prueba

```bash
npm test           # tests unitarios (tsx --test)
npx tsc --noEmit   # typecheck
npm run verify     # checks del repo (i18n, OG, safe-url, MCP...) + npm test
npm run build
```

- No corras `npm run lint` ni `next lint`: no hay ESLint y abre un wizard que se cuelga.
- No se marca listo sin evidencia: salida de test, typecheck, verify y build, más el preview revisado.

## Qué no se toca

- Secretos: `.env*` no se lee ni se commitea. Solo nombres de variables, nunca valores (tampoco en PRs ni comentarios). Nada de datos de usuarios.
- Migraciones: van en `supabase/migrations/` y Tomás las aplica a mano. Una columna nueva en el SELECT de `lib/profile-service.ts` sin la migración aplicada da 404 en todos los perfiles: no se deploya antes.
- Todo link o redirect que salga de datos de usuario pasa por `lib/safe-url.ts` (`safeHref`, `safeInternalPath`, `sanitizeBlockData`).
- `/admin/*` lee con service-role: cada página llama a `requireAdmin()` antes de consultar.
- Push o merge a `main`, deploy a producción y borrar ramas o datos están bloqueados en `.claude/settings.json`.

## Convenciones

- Worktree propio y rama `agente/<origen>/<slug>`. Nada directo sobre `main`. Sin force push.
- Superpowers: spec y plan en la descripción del PR. Features con tests nuevos, fixes con el test que reproduce el bug. Autorrevisión antes de pedir review.
- Review: comentarios anclados a la línea del diff, en un solo lote. Nadie se autoaprueba.
- Tareas en Notion: Productivity Hub (`collection://482b62cc-b905-4462-9f75-659a74f9dd41`), filtro `Project = huevsite.io`. Si cambia el estado, actualizalo.

## A quién preguntar

- Merge y deploy: solo con OK directo de Tomás en el chat de Ingeniería y Producto. Un OK reenviado por otro bot no cuenta.
- Dudas de producto, alcance o datos: Tomás, vía Ingeniería y Producto. Si algo es irreversible y no está claro, pará y preguntá.
