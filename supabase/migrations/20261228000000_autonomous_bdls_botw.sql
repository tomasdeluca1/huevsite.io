-- Builder de la Semana y Build of the Week sin intervención manual.
--
-- Tomás la aplica a mano en el SQL editor. Es idempotente y no borra nada.
-- El código funciona antes de aplicarla, con menos garantías: sin
-- social_post_deliveries se publica igual pero no hay reintentos, y sin
-- ops_alert_cooldowns el cooldown de las alertas vive en memoria.

-- 1. Una fila por pieza y por red. La clave única es la que impide publicar dos
-- veces. payload guarda el contenido exacto para que el reintento no recalcule nada.
-- last_error = 'in_progress' marca un envío reclamado que todavía no terminó.
CREATE TABLE IF NOT EXISTS public.social_post_deliveries (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind             text NOT NULL,
  entity_id        text NOT NULL,
  network          text NOT NULL CHECK (network IN ('x', 'linkedin', 'instagram')),
  status           text NOT NULL CHECK (status IN ('sent', 'failed', 'skipped')),
  post_id          text,
  attempts         integer NOT NULL DEFAULT 0,
  last_error       text,
  last_http_status integer,
  last_attempt_at  timestamptz,
  sent_at          timestamptz,
  payload          jsonb NOT NULL,
  created_at       timestamptz NOT NULL DEFAULT now(),
  UNIQUE (kind, entity_id, network)
);

CREATE INDEX IF NOT EXISTS idx_social_post_deliveries_failed
  ON public.social_post_deliveries (last_attempt_at)
  WHERE status = 'failed';

-- 2. Última vez que salió cada alerta técnica (flujo + servicio + grupo de status).
CREATE TABLE IF NOT EXISTS public.ops_alert_cooldowns (
  alert_key    text PRIMARY KEY,
  last_sent_at timestamptz NOT NULL DEFAULT now()
);

-- RLS prendido y sin políticas: solo las toca el service role de los crons.
ALTER TABLE public.social_post_deliveries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ops_alert_cooldowns ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.social_post_deliveries FROM anon, authenticated;
REVOKE ALL ON public.ops_alert_cooldowns FROM anon, authenticated;

-- 3. Cuándo se reclamó el mail al ganador de Build of the Week.
ALTER TABLE IF EXISTS public.build_of_the_week_winners
  ADD COLUMN IF NOT EXISTS winner_notified_at timestamptz;

-- 4. Cierre automático de la entrevista: 'no_form', 'not_approved' o 'revision_limit'.
-- El estado pasa a 'expired', que ya existe en el CHECK de status.
ALTER TABLE public.builder_interviews
  ADD COLUMN IF NOT EXISTS closed_at timestamptz,
  ADD COLUMN IF NOT EXISTS closed_reason text;
