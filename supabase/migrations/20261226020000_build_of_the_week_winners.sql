-- Ganadores de Build of the Week: un lanzamiento de Builders Hunt por semana.
-- No confundir con la tarjeta "Build of the Week" de /feed, que es un sponsor.
--
-- week usa la misma clave 'YYYY-Wxx' que showcase_winners.week, así los dos
-- premios se alinean por semana. user_id es el autor del lanzamiento (para el score).
--
-- Tomás la aplica a mano en el SQL editor, antes de 20261226030000. Sin la tabla,
-- la app muestra la lista vacía. Idempotente.
CREATE TABLE IF NOT EXISTS public.build_of_the_week_winners (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  week              text NOT NULL,
  project_launch_id uuid NOT NULL REFERENCES public.project_launches(id) ON DELETE CASCADE,
  user_id           uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  decided_by        text NOT NULL DEFAULT 'admin',
  created_at        timestamptz NOT NULL DEFAULT now(),
  UNIQUE (week)
);

CREATE INDEX IF NOT EXISTS idx_build_of_the_week_winners_user ON public.build_of_the_week_winners (user_id);
CREATE INDEX IF NOT EXISTS idx_build_of_the_week_winners_week ON public.build_of_the_week_winners (week);

-- Lectura pública. Las escrituras pasan por /api/admin/build-winner con
-- service-role, así que no hace falta ninguna política de escritura.
ALTER TABLE public.build_of_the_week_winners ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "public read build winners" ON public.build_of_the_week_winners;
CREATE POLICY "public read build winners" ON public.build_of_the_week_winners
  FOR SELECT TO anon, authenticated USING (true);

GRANT SELECT ON public.build_of_the_week_winners TO anon, authenticated;
