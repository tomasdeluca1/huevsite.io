-- Recálculo idempotente del builder score.
-- Usa la función ya desplegada (migración 20261226040000_remove_subsites_from_score.sql).
-- Correrlo dos veces deja el mismo resultado.
--
-- Tomás lo aplica a mano en el SQL editor de Supabase, después de la migración
-- que actualiza la fórmula. No lo ejecuta el deploy ni un agente.
-- Escribe profiles.builder_score de todos los perfiles.

SELECT public.recompute_all_builder_scores();
