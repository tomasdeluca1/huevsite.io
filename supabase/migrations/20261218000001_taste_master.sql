-- Taste Master: postulación, sugerencias de board y notificaciones in-app.
-- Tomás lo aplica a mano. No lo ejecuta el deploy ni un agente.
-- Idempotente: IF NOT EXISTS, policies con DROP previo, grants explícitos.
--
-- Las tablas nuevas no quedan expuestas solas (Data API, oct 2026): cada GRANT
-- está escrito. Las escrituras pasan por service_role en las API routes.
-- community_role no lo puede cambiar el usuario autenticado.

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS community_role text;

DO $$ BEGIN
  ALTER TABLE public.profiles
    ADD CONSTRAINT profiles_community_role_check
    CHECK (community_role IS NULL OR community_role IN ('taste_master'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

GRANT SELECT (community_role) ON TABLE public.profiles TO anon, authenticated;

-- Trigger propio, SECURITY INVOKER, para que current_user sea el rol de la
-- request. Un UPDATE directo de community_role desde el cliente se rechaza.
CREATE OR REPLACE FUNCTION public.enforce_community_role_readonly()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  IF current_user <> 'authenticated' THEN
    RETURN NEW;
  END IF;
  IF to_jsonb(OLD) ? 'community_role'
     AND to_jsonb(NEW) ? 'community_role'
     AND (to_jsonb(OLD)->'community_role') IS DISTINCT FROM (to_jsonb(NEW)->'community_role') THEN
    RAISE EXCEPTION 'community_role is read-only'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS enforce_community_role_readonly ON public.profiles;
CREATE TRIGGER enforce_community_role_readonly
BEFORE UPDATE ON public.profiles
FOR EACH ROW
EXECUTE FUNCTION public.enforce_community_role_readonly();

REVOKE ALL ON FUNCTION public.enforce_community_role_readonly() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.enforce_community_role_readonly() FROM anon, authenticated;

CREATE TABLE IF NOT EXISTS public.taste_master_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  pitch text NOT NULL CHECK (char_length(pitch) BETWEEN 20 AND 800),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz
);

CREATE UNIQUE INDEX IF NOT EXISTS taste_master_applications_one_pending
  ON public.taste_master_applications (user_id)
  WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS taste_master_applications_status_idx
  ON public.taste_master_applications (status, created_at DESC);

CREATE TABLE IF NOT EXISTS public.taste_suggestions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  board_index smallint NOT NULL DEFAULT 0 CHECK (board_index BETWEEN 0 AND 2),
  blocks jsonb NOT NULL,
  note text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'applied', 'dismissed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  CONSTRAINT taste_suggestions_not_self CHECK (author_id <> owner_id),
  CONSTRAINT taste_suggestions_blocks_array CHECK (jsonb_typeof(blocks) = 'array')
);

CREATE INDEX IF NOT EXISTS taste_suggestions_owner_idx
  ON public.taste_suggestions (owner_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  kind text NOT NULL,
  title text NOT NULL,
  body text,
  href text,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS notifications_user_unread_idx
  ON public.notifications (user_id, created_at DESC)
  WHERE read_at IS NULL;

ALTER TABLE public.taste_master_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.taste_suggestions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS taste_applications_select_own ON public.taste_master_applications;
CREATE POLICY taste_applications_select_own
  ON public.taste_master_applications
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS taste_suggestions_select_involved ON public.taste_suggestions;
CREATE POLICY taste_suggestions_select_involved
  ON public.taste_suggestions
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = author_id OR (SELECT auth.uid()) = owner_id);

DROP POLICY IF EXISTS notifications_select_own ON public.notifications;
CREATE POLICY notifications_select_own
  ON public.notifications
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

GRANT SELECT ON public.taste_master_applications TO authenticated;
GRANT SELECT ON public.taste_suggestions TO authenticated;
GRANT SELECT ON public.notifications TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.taste_master_applications TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.taste_suggestions TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.notifications TO service_role;

-- Aplica la sugerencia en una sola transacción: borra el board publicado
-- del dueño y escribe la copia. Solo service_role (la API ya verificó al dueño).
CREATE OR REPLACE FUNCTION public.apply_taste_suggestion(p_suggestion_id uuid, p_owner_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sugg public.taste_suggestions%ROWTYPE;
  v_block jsonb;
  v_i integer := 0;
BEGIN
  SELECT * INTO v_sugg
  FROM public.taste_suggestions
  WHERE id = p_suggestion_id
    AND owner_id = p_owner_id
    AND status = 'pending';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'suggestion not found' USING ERRCODE = 'P0002';
  END IF;

  DELETE FROM public.blocks
  WHERE user_id = p_owner_id
    AND sub_site_id IS NULL
    AND board_index = v_sugg.board_index;

  FOR v_block IN SELECT value FROM jsonb_array_elements(v_sugg.blocks)
  LOOP
    v_i := v_i + 1;
    INSERT INTO public.blocks (user_id, type, data, visible, "order", col_span, row_span, sub_site_id, board_index)
    VALUES (
      p_owner_id,
      v_block->>'type',
      COALESCE(v_block->'data', '{}'::jsonb),
      COALESCE((v_block->>'visible')::boolean, true),
      COALESCE((v_block->>'order')::integer, v_i),
      LEAST(GREATEST(COALESCE((v_block->>'colSpan')::integer, 1), 1), 4),
      LEAST(GREATEST(COALESCE((v_block->>'rowSpan')::integer, 1), 1), 4),
      NULL,
      v_sugg.board_index
    );
  END LOOP;

  UPDATE public.taste_suggestions
  SET status = 'applied', resolved_at = now()
  WHERE id = p_suggestion_id;
END;
$$;

REVOKE ALL ON FUNCTION public.apply_taste_suggestion(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.apply_taste_suggestion(uuid, uuid) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_taste_suggestion(uuid, uuid) TO service_role;
