# huevsite.io — contexto de referencia para agentes

Movido del `CLAUDE.md` el 13-nov-2026 para que no se cargue en cada sesión. Leer la sección que toque.

### API Routes of Note
| Route | Purpose |
|-------|---------|
| `PATCH /api/profile` | Update profile fields (guarded by `allowedFields`) |
| `POST/PUT /api/blocks` | Create/update blocks |
| `POST /api/blocks/reorder` | Reorder blocks |
| `GET /api/social/showcase` | Showcase data for landing page |
| `POST /api/ai/*` | AI-assisted block generation |
| `POST /api/linktree` | Import from Linktree URL |
| `GET /api/og/[username]` | Dynamic OG image |
| `POST /api/webhooks` | Lemon Squeezy payment webhooks |
| `POST /api/webhooks/rebill` | Rebill payment webhooks (Pro Fundador) |
| `GET /api/checkout/pro-fundador` | Private Pro Fundador checkout (Rebill). Off without env vars |
| `GET /api/cron/personal-weekly-summary` | Personal weekly summary. Off unless PERSONAL_WEEKLY_SUMMARY_ENABLED=true |
| `POST /api/cron/monthly-digest` | Monthly digest email (Vercel cron) |
| `GET /api/admin/pick-winner` | Builder de la Semana: Monday 03:00 UTC cron |
| `GET /api/cron/pick-build-winner` | Build of the Week: Monday 03:05 UTC cron. `?week=` re-runs a closed week, safe to repeat |
| `GET /api/cron/bdls-followup-alert` | Daily 19:00 UTC: BDLS reminders, auto-close, BOTW completion, social retries |

### CSS Architecture
`.huevsite-block` in `app/globals.css` is the base block style — it has `overflow: hidden` which clips any absolutely-positioned children (tooltips, dropdowns). Use `!overflow-visible` on the element when needed. CSS variables defined in globals: `--radius-sm: 8px`, `--radius: 14px`, `--radius-lg: 20px`, `--radius-xl: 28px` (overridden per-user via style tag).

### Supabase Clients
- Server components / API routes: `lib/supabase/server.ts` or `lib/profile-service.ts` (uses SSR client with cookies)
- Client components: `lib/supabase.ts` (browser client)

## Environment Variables
```
NEXT_PUBLIC_SUPABASE_URL
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY
SUPABASE_SERVICE_ROLE_KEY
NEXT_PUBLIC_SITE_URL
LEMON_SQUEEZY_API_KEY / WEBHOOK_SECRET / CHECKOUT_URL
LEMON_SQUEEZY_STORE_ID        # Store ID used to create yearly Pro checkouts
LEMON_SQUEEZY_YEARLY_VARIANT_ID # Optional override for the $79 USD yearly variant (no Lemon trial)
REBILL_API_KEY / REBILL_PLAN_ID / REBILL_WEBHOOK_SIGNING_SECRET  # Pro Fundador (USD 29/año). Sin las tres, checkout y webhook quedan apagados
PERSONAL_WEEKLY_SUMMARY_ENABLED  # "true" para el envío real del resumen semanal personal. Apagado por defecto
NEXT_PUBLIC_FF_SOCIAL          # "true" to enable social features
ADMIN_SECRET
CRON_SECRET                    # Bearer token Vercel sends to every cron
RESEND_API_KEY                 # transactional email
NOTIFY_EMAIL                   # where technical failures of the automatic flows go (lib/ops-alert.ts). Unset: only logged
BUFFER_API_KEY                 # Buffer API key for X, LinkedIn and Instagram posts
BUFFER_X_CHANNEL_ID            # Buffer channel id for @huevsite_io on X
BUFFER_LINKEDIN_CHANNEL_ID     # Buffer channel id for the LinkedIn page
BUFFER_IG_CHANNEL_ID           # Buffer channel id for Instagram. Any channel left unset is skipped
GITHUB_TOKEN                   # app-level GitHub PAT (classic, no scopes needed for public data) used by lib/github-service.ts. Raises the API limit to 5000/h and unlocks GraphQL (real contribution heatmap + per-month commits). Without it, the GitHub block falls back to unauthenticated REST (rate-limited, no heatmap/commits).
LAUNCHY_WEBHOOK_SECRET         # shared secret for the inbound Launchy webhook (app/api/webhooks/launchy). Must match HUEVSITE_WEBHOOK_SECRET in the launchy repo. Generate with: openssl rand -base64 32
LEMON_BOOST_VARIANT_ID         # Lemon variant id of the one-time $12 "Launch boost" product — order_created with this variant flips project_launches.featured (webhook validates ownership via custom_data)
NEXT_PUBLIC_LEMON_BOOST_CHECKOUT_URL  # checkout URL of the boost product; the "Destacar mi lanzamiento" button in DiscoveryRail stays hidden until this is set
LEMON_FOUNDER_129_CHECKOUT_URL  # Live, single-variant Founder checkout at $129 (see Founder price cutover below)
LEMON_FOUNDER_129_VARIANT_ID    # Optional additional Founder variant recognized by the lifetime webhook
FOUNDER_SEATS_CAP              # Legacy campaign counter only: counts paid, non-refunded Founder orders in lemon_purchases
FOUNDER_NEXT_PRICE             # price communicated after the batch sells out (default "$129") — shown in the founder-batch email
UMAMI_WEBSITE_ID                # server-side checkout_start and verified purchase events (optional)
GA4_MEASUREMENT_ID / GA4_API_SECRET  # server-side begin_checkout and verified purchase events (optional; both required for GA4)
NEXT_PUBLIC_LAUNCHY_URL        # base URL of Launchy (default https://launchy.huevsite.com) — used to build the "Lanzar en Launchy" deep link
TYPEFULLY_API_KEY              # Typefully API key (Settings → API). Used by lib/linkedin.ts (v2 API) for the community milestone and weekly digest LinkedIn posts. BDLS and BOTW use Buffer
TYPEFULLY_SOCIAL_SET_ID        # Typefully social set with the huevsite.io LinkedIn page connected. Without both vars, LinkedIn posts are skipped with a warning (announcements still tweet)
```

Lemon must deliver `order_created`, `order_refunded`, and `subscription_payment_success` for purchase analytics and the Founder counter. Ensure `supabase/migrations/20261101000000_lemon_purchases.sql` is applied, then reconcile historical Founder orders and refunds:

```sh
npx tsx scripts/backfill-founder-purchases.ts --output "$HOME/founder-backfill.sql"
```

Load `LEMONSQUEEZY_API_KEY` (or `LEMON_SQUEEZY_API_KEY`) in the environment and configure `LEMON_LIFETIME_VARIANT_ID` / `LEMON_FOUNDER_129_VARIANT_ID` if applicable. The dry run only reads Lemon and writes a private SQL file with unlinked historical orders; review the counts and SQL before running it. To link buyers where possible instead, add `--apply`, choose a fresh output filename, and supply `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`. The API does not reliably return checkout custom data, so the apply path falls back to the webhook's email lookup. Neither path changes profile entitlements, sends analytics, or backfills Pro subscriptions.

### Founder price cutover

- The site uses the $79 checkout through December 31, 2026, Buenos Aires time. At January 1, 2027 00:00 ART (03:00 UTC), it switches to $129.
- The live Lemon Squeezy product **Huevsite Founder — Lifetime** (product ID `1493527`) has one default variant (`2326874`) at **USD 129.00 one-time**. Set `LEMON_FOUNDER_129_CHECKOUT_URL` to this product's `buy_now_url` and redeploy before the cutoff. The webhook recognizes this variant and the original $79 variant without an env override. With the $129 checkout URL missing, the post-cutoff checkout stays disabled rather than charging $79.
- At the cutoff, unpublish/disable purchases on the old $79 product/variant in Lemon and verify that its previously shared checkout URLs can no longer accept payment. The app cannot revoke an already-open or copied external Lemon link. Keep the old variant ID recognized by the webhook for refunds.

## Database: `profiles` table (key columns)
```sql
accent_color TEXT DEFAULT '#C8FF00'
border_radius TEXT DEFAULT '1.5rem'   -- migration 20260326000000
layout TEXT DEFAULT 'dev_heavy'       -- 'dev_heavy' | 'founder_heavy' | 'minimal' | 'creative'
subscription_tier TEXT                -- 'free' | 'pro'
builder_score INT
custom_domain TEXT
```
Migrations live in `supabase/migrations/` and must be applied manually via the Supabase SQL Editor — there is no CLI configured.

---

Movido del `CLAUDE.md` el 29-nov-2026 (recorte a una pantalla). Es arquitectura que se puede leer en el código; queda acá como mapa.

## Arquitectura

huevsite.io is a link-in-bio builder for builders/founders. Users build a public profile at `huevsite.io/[username]` by composing blocks (projects, stack, metrics, etc.) in a drag-and-drop editor.

### Request Flow

**Public profile** (`/[username]`):
`app/[username]/page.tsx` (server) → `profileService.getProfile()` → `ProfileGrid` + `ProfileHeader` components. Per-user CSS vars (`--accent`, `--radius-xl`) are injected via a `<style>` tag on the server, making all `.huevsite-block` elements respond to user customization without JS.

**Builder/Editor** (`/dashboard`):
`app/dashboard/page.tsx` (single large client component ~1100 lines) holds all state. `DashboardSidebar` handles design controls and block management. `BlockEditorModal` handles per-block editing. Changes persist via `PATCH /api/profile` and `PUT/PATCH /api/blocks/[id]`.

**Sub-sites** (`/[username]/[slug]`), retired:
The feature is gone from the UI. The route only redirects to the profile (`lib/legacy-sub-site.ts`). `sub_sites` and the blocks with a `sub_site_id` stay in the database; reads of the main profile filter `sub_site_id IS NULL`. `lib/retired-blocks.ts` lists block types that are no longer rendered.

### Key Patterns

**Adding a new per-user profile property** (e.g. `border_radius`):
1. Migration in `supabase/migrations/YYYYMMDD_name.sql`
2. Add to SELECT in both queries in `lib/profile-service.ts`
3. Map in `_transformProfile` with a fallback default
4. Add to `allowedFields` array in `app/api/profile/route.ts`
5. Inject as CSS var in `<style>` tag in `app/[username]/page.tsx` AND `app/[username]/[slug]/page.tsx`
6. Add UI control in `components/dashboard/Sidebar.tsx` + handler in `app/dashboard/page.tsx`
> ⚠️ If a column is in the SELECT but doesn't exist in the DB yet, Supabase returns an error and `getProfile` returns `null` → 404 on all profile pages. Apply migration before deploying.

**Feature flags**: `lib/feature-flags.ts` reads `NEXT_PUBLIC_FF_*` env vars. Currently only `socialNetwork` (`NEXT_PUBLIC_FF_SOCIAL`). Check with `isEnabled("socialNetwork")`.

**Block save flow**: Blocks are stored in a `blocks` table with `user_id`, `sub_site_id` (null for main profile), `type`, `order`, `col_span`, `row_span`, `visible`, and a `data` JSONB column holding all block-specific content. When a hero block is saved, `syncOwnerAvatarFromHero` in `app/api/blocks/route.ts` syncs the avatar to the profile or sub_site row.

**Score system**: `lib/score-service.ts` — builder score is recomputed after profile/block changes. Score affects showcase visibility (requires `builder_score >= 300` to appear in random showcase).

**URLs que escribe el usuario** (`lib/safe-url.ts`): React 18 no bloquea `javascript:` en `href`, y cualquier script en el origen puede crear un token del MCP con la sesión del usuario. Por eso: todo link que salga de datos de un bloque pasa por `safeHref()` (o `withOutboundUtm` de `lib/outbound-utm.ts` / `safeHttpUrl`), todo redirect o "volver a" que venga de la URL pasa por `safeInternalPath()`, y el JSON de un bloque pasa por `sanitizeBlockData()` al guardar y al leer para el perfil público. `scripts/verify-safe-url.ts` lo cubre.

**Regla de Builders Hunt** (`lib/launch-limit.ts`): Build of the Week es una competencia semanal, 1 producto por builder por `launch_week` (ISO, lunes a domingo UTC), en todos los planes. `launch_week` es la semana objetivo: la que está en curso o la próxima, que puede agendar cualquiera; más adelante sigue siendo Pro. Lo aplica `createLaunch()`, así cubre la API y el MCP; ahí también se guarda el voto propio del builder (`lib/launch-votes.ts`), que en un agendado queda oculto hasta su lunes; `POST /api/launches` responde 429 `WEEKLY_LAUNCH_LIMIT` con `nextAvailableAt` y `existingLaunchId`. Free tiene además 1 lanzamiento por mes calendario, que cuenta en el mes en que se publica (uno agendado para el 4 de enero usa enero, no diciembre), y `nextAvailableAt` ya contempla los dos topes. Los dos lugares salen en `GET /api/launches` y en `GET /api/launches/quota` como `weeklyQuota` y `nextWeekQuota`.

**Visibilidad de los agendados** (`lib/launch-week.ts`): se deriva siempre de la fecha con `hasLaunchWeekStarted()` o, en SQL, `launch_week <= currentLaunchWeek()`. No hay cron ni flag que actualizar, y `project_launches.scheduled` es solo histórico: no filtres por él. `launched_at` guarda cuándo se publica (el lunes 00:00 UTC si se agendó) y `created_at` cuándo se postuló. Toda lectura pública nueva de `project_launches` tiene que filtrar por semana; de los futuros solo se muestra la cantidad. `GET /api/launches` devuelve una semana (`?week=`, por defecto la actual; `?launch=` abre la de ese lanzamiento).

**Premios semanales sin intervención** (BDLS y BOTW): los dos crons del lunes eligen, avisan por mail y publican; el cron diario completa y reintenta. Todo post pasa por `publishSocial()` (`lib/social-deliveries.ts`), que reclama una fila por red en `social_post_deliveries` antes de llamar a Buffer: si la corrida se corta en el medio no se reintenta, para no duplicar. La entrevista de BDLS es opcional: se genera solo con `form_submitted_at`, se publica con la aprobación del builder o, si no responde, sola al vencer `expires_at` (`closed_reason = 'auto_published_no_response'`), con recordatorios a ~48 h y ~24 h. Sin form se cierra al vencer sin publicar (`status = 'expired'`, `closed_reason = 'no_form'`). Ninguno de los dos finales avisa a nadie. `sendOpsAlert()` (`lib/ops-alert.ts`) es solo para fallas técnicas, con cooldown de 6 horas por flujo, servicio y status.

**Links compartidos**: la metadata de cada página pública sale de `pageMetadata()` (`lib/seo.ts`), siempre con imagen explícita: una página que define `openGraph` sin `images` pierde la que heredaría. Las imágenes OG se arman con el kit de `lib/og/shared.tsx` y se renderizan con `renderOg()` (`lib/og/render.tsx`), que termina el PNG antes de responder y cae a `BrandFallback` si algo falla. Los títulos van por `FitText` (`lib/og/text.ts`), que mide con los anchos reales de la fuente. Al cambiar el diseño, subí `OG_DESIGN` en `lib/seo.ts`: los crawlers cachean por URL.

**Panel de actividad** (`/admin/actividad`): línea de tiempo de todo lo que pasa (altas, ediciones, pagos, visitas, MCP). Las fuentes son la lista `SOURCES` de `lib/admin-activity.ts`; una tabla nueva se suma ahí con su columna de fecha, su columna de usuario y un `toDraft`. Lee con service-role, así que la página llama a `requireAdmin()` antes de consultar.

**OG Images**: `app/api/og/[username]/route.tsx` generates dynamic OG images per user.
