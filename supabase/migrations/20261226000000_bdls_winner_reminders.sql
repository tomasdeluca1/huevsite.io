-- Recordatorios automáticos al ganador de Builder de la Semana:
-- winner_reminder_count cuenta los envíos reclamados. El cron lo sube con un
-- update condicional antes de mandar, así dos corridas no duplican el mail.
-- winner_reminder_sent_at es el momento del último envío reclamado.
-- winner_reminder_error guarda el motivo si ese último envío falló.

ALTER TABLE public.builder_interviews
  ADD COLUMN IF NOT EXISTS winner_reminder_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS winner_reminder_sent_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS winner_reminder_error TEXT;
