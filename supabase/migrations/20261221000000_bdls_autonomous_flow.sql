-- Flujo autónomo de Builder de la Semana:
-- form_submitted_at distingue el envío real del builder del prellenado
-- del pipeline del lunes (submitted_at / status=ready).
-- revision_count limita a 2 regeneraciones automáticas.
-- admin_alerted_at hace idempotente el cron de alerta del viernes.

ALTER TABLE public.builder_interviews
  ADD COLUMN IF NOT EXISTS form_submitted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS revision_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS admin_alerted_at TIMESTAMPTZ;
