-- Builders Hunt: los votos de un agendado no se leen antes de su lunes.
--
-- Al postular se guarda solo el voto propio del builder, también si el
-- lanzamiento es para la próxima semana. La API REST de Supabase es pública con
-- la anon key y la policy anterior (USING (true)) dejaba leer esa fila, o sea
-- quién agendó. Ahora un voto se ve solo si se ve su lanzamiento: la subconsulta
-- pasa por la policy de project_launches (20261228150000).
--
-- Aplicar a mano en el SQL editor de Supabase. Se puede correr más de una vez.
-- La app no depende de esto: lee y escribe con service role, que no pasa por RLS.
ALTER TABLE public.project_upvotes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "public read upvotes" ON public.project_upvotes;
CREATE POLICY "public read upvotes" ON public.project_upvotes
  FOR SELECT
  USING (
    EXISTS (SELECT 1 FROM public.project_launches l WHERE l.id = project_launch_id)
  );
