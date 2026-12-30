-- Pro Fundador (USD 29/año por Rebill) y el resumen semanal personal.
-- Tomás la aplica a mano en el SQL editor. Idempotente.
-- El checkout y el webhook quedan apagados mientras falten las variables de Rebill.
-- El SELECT público de profiles no incluye IDs de Rebill: van sin GRANT, como lemon_squeezy_*.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS rebill_customer_id text,
  ADD COLUMN IF NOT EXISTS rebill_subscription_id text,
  ADD COLUMN IF NOT EXISTS pro_fundador boolean NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_profiles_rebill_subscription_id
  ON public.profiles (rebill_subscription_id)
  WHERE rebill_subscription_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_profiles_pro_fundador
  ON public.profiles (pro_fundador)
  WHERE pro_fundador = true;

-- El destacado del directorio lee p.pro_fundador. La vista corre con
-- security_invoker, así que anon/authenticated necesitan SELECT de esa columna.
GRANT SELECT (pro_fundador) ON TABLE public.profiles TO anon, authenticated;

-- Copia de 20261226010000_profiles_gender.sql más p.pro_fundador.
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
  p.pro_fundador,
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

-- Un usuario autenticado no puede marcarse Pro Fundador ni pegarse un ID de Rebill.
CREATE OR REPLACE FUNCTION public.enforce_profile_column_privileges()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_old JSONB;
  v_new JSONB;
  v_locked_columns TEXT[] := ARRAY[
    'builder_score',
    'is_monthly_winner',
    'winner_month',
    'is_profile_verified',
    'has_good_reputation',
    'is_top_matchmaker',
    'subscription_tier',
    'pro_since',
    'lemon_squeezy_customer_id',
    'lemon_squeezy_subscription_id',
    'rebill_customer_id',
    'rebill_subscription_id',
    'pro_fundador',
    'ai_credits',
    'referral_code',
    'pro_referrals_count',
    'referral_reward_expires_at',
    'free_trial_claimed_at',
    'free_trial_started_at',
    'free_trial_ends_at',
    'twitter_share_unlocked',
    'extra_blocks_from_share'
  ];
  v_col TEXT;
BEGIN
  IF current_user <> 'authenticated' THEN
    RETURN NEW;
  END IF;

  v_old := to_jsonb(OLD);
  v_new := to_jsonb(NEW);

  FOREACH v_col IN ARRAY v_locked_columns LOOP
    IF (v_old ? v_col) AND (v_new ? v_col) AND ((v_old -> v_col) IS DISTINCT FROM (v_new -> v_col)) THEN
      RAISE EXCEPTION 'Column % is read-only and can only be updated via service-role API routes.', v_col
        USING ERRCODE = '42501';
    END IF;
  END LOOP;

  RETURN NEW;
END;
$$;

CREATE TABLE IF NOT EXISTS public.rebill_checkout_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  payment_link_id text NOT NULL,
  utm_source text,
  utm_medium text,
  utm_campaign text,
  utm_content text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT rebill_checkout_sessions_link_unique UNIQUE (payment_link_id)
);

CREATE INDEX IF NOT EXISTS rebill_checkout_sessions_user_id_idx
  ON public.rebill_checkout_sessions (user_id);

ALTER TABLE public.rebill_checkout_sessions ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.rebill_webhook_events (
  log_id text PRIMARY KEY,
  event_name text NOT NULL,
  processed_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.rebill_webhook_events ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.personal_weekly_summary_sends (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  week_key text NOT NULL,
  sent_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, week_key)
);

ALTER TABLE public.personal_weekly_summary_sends ENABLE ROW LEVEL SECURITY;
