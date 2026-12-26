-- Género opcional en el perfil, para el filtro Hombre / Mujer de Explorar.
-- NULL = no lo cargó o prefiere no decirlo. Nunca se infiere por el nombre.
--
-- Tomás la aplica a mano en el SQL editor. La app degrada sola si falta:
-- /api/explore devuelve genderUnavailable y el guardado del perfil la ignora.
-- Idempotente.
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS gender text;

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_gender_check;
ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_gender_check CHECK (gender IS NULL OR gender IN ('male', 'female'));

CREATE INDEX IF NOT EXISTS idx_profiles_gender ON public.profiles (gender);

-- profiles tiene SELECT por columna para anon/authenticated y la vista corre con
-- security_invoker: sin este grant, /api/explore da "permission denied" (le pasó
-- a country, ver 20261110190000_grant_profiles_country_select.sql).
GRANT SELECT (gender) ON TABLE public.profiles TO anon, authenticated;

-- Copia exacta de 20260626000000_explore_github_commits.sql (última definición)
-- más p.gender. DROP VIEW se lleva las opciones y los grants, y ninguna migración
-- anterior deja escrito el security_invoker de producción: acá van explícitos.
DROP VIEW IF EXISTS public.profiles_explore;

CREATE VIEW public.profiles_explore
WITH (security_invoker = true) AS
SELECT
  p.id,
  p.username,
  p.name,
  p.image,
  p.tagline,
  p.accent_color,
  p.pro_since,
  p.created_at,
  p.updated_at,
  p.builder_score,
  p.country,
  p.gender,
  EXISTS(
    SELECT 1 FROM public.showcase_winners sw
    WHERE sw.user_id = p.id
    AND sw.week = (SELECT MAX(week) FROM public.showcase_winners)
  ) as is_winner,
  (SELECT count(*) FROM public.follows f WHERE f.following_id = p.id) as followers_count,
  (SELECT count(*) FROM public.showcase_nominations sn WHERE sn.user_id = p.id) as nominations_count,
  (SELECT count(*) FROM public.endorsements e WHERE e.to_id = p.id) as endorsements_count,
  (SELECT count(*) FROM public.sub_sites s WHERE s.user_id = p.id) as subsites_count,
  COALESCE((
    SELECT MAX(
      CASE WHEN b.data->'stats'->>'commitsThisYear' ~ '^[0-9]+$'
           THEN (b.data->'stats'->>'commitsThisYear')::int
           ELSE 0 END
    )
    FROM public.blocks b
    WHERE b.user_id = p.id
      AND b.type = 'github'
      AND b.visible = true
      AND b.sub_site_id IS NULL
  ), 0) as github_commits_year,
  COALESCE((
    SELECT (elem->>'count')::int
    FROM public.blocks b
    CROSS JOIN LATERAL jsonb_array_elements(
      CASE WHEN jsonb_typeof(b.data->'stats'->'commitsByMonth') = 'array'
           THEN b.data->'stats'->'commitsByMonth'
           ELSE '[]'::jsonb END
    ) elem
    WHERE b.user_id = p.id
      AND b.type = 'github'
      AND b.visible = true
      AND b.sub_site_id IS NULL
      AND elem->>'count' ~ '^[0-9]+$'
    ORDER BY elem->>'month' DESC
    LIMIT 1
  ), 0) as github_commits_month
FROM public.profiles p
WHERE p.username IS NOT NULL;

GRANT SELECT ON public.profiles_explore TO anon, authenticated, service_role;
