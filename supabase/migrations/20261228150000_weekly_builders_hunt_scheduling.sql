-- Builders Hunt: postulación anticipada para la próxima semana.
--
-- La semana objetivo es la launch_week que ya existe ('YYYY-Wxx', ISO, lunes a
-- domingo UTC): no hay columnas nuevas. Un agendado se ve solo cuando
-- launch_week <= semana actual, sin cron ni flags que actualizar. `scheduled`
-- queda como dato histórico de cómo se creó.
--
-- Aplicar a mano en el SQL editor de Supabase. Se puede correr más de una vez.
-- El código funciona igual sin esto: la API valida el límite y filtra los
-- agendados. La migración cierra dos huecos que la API sola no puede cubrir.

-- 1. Un producto por builder por semana, también si llegan dos pedidos a la vez.
-- Es parcial porque antes de la regla semanal un builder podía tener varios en
-- la misma semana, y esas filas harían fallar un índice único completo. 2027-W01
-- arranca el lunes 4/1/2027. Si falla por duplicados, esto los muestra:
--   SELECT user_id, launch_week, count(*) FROM public.project_launches
--   WHERE launch_week >= '2027-W01' GROUP BY 1, 2 HAVING count(*) > 1;
CREATE UNIQUE INDEX IF NOT EXISTS uq_project_launches_user_week
  ON public.project_launches (user_id, launch_week)
  WHERE launch_week >= '2027-W01';

-- 2. La API REST de Supabase es pública con la anon key, y la policy anterior
-- (USING (true)) dejaba leer los agendados. Ahora se ven desde su lunes 00:00
-- UTC; antes, solo su dueño. El service role de la app no pasa por RLS.
ALTER TABLE public.project_launches ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "public read launches" ON public.project_launches;
CREATE POLICY "public read launches" ON public.project_launches
  FOR SELECT
  USING (
    launch_week <= to_char(now() AT TIME ZONE 'UTC', 'IYYY"-W"IW')
    OR user_id = (SELECT auth.uid())
  );

COMMENT ON COLUMN public.project_launches.scheduled IS
  'Se creó para una semana futura. Histórico: la visibilidad sale de launch_week.';
COMMENT ON COLUMN public.project_launches.launched_at IS
  'Cuándo se publica: al postularlo o, si se agendó, el lunes 00:00 UTC de su semana.';
