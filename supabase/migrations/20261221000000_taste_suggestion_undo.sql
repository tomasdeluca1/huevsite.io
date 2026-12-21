-- Taste Master: snapshot del board para comparar y deshacer una sugerencia aplicada.
-- Tomás lo aplica a mano ANTES del deploy. No lo ejecuta el deploy ni un agente.
-- Idempotente: ADD COLUMN IF NOT EXISTS, CREATE OR REPLACE, grants explícitos.

ALTER TABLE public.taste_suggestions
  ADD COLUMN IF NOT EXISTS source_fingerprint text;

ALTER TABLE public.taste_suggestions
  ADD COLUMN IF NOT EXISTS previous_blocks jsonb;

ALTER TABLE public.taste_suggestions
  ADD COLUMN IF NOT EXISTS undone_at timestamptz;

-- Aplica la sugerencia y guarda el board anterior en previous_blocks.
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
  v_prev jsonb;
BEGIN
  SELECT * INTO v_sugg
  FROM public.taste_suggestions
  WHERE id = p_suggestion_id
    AND owner_id = p_owner_id
    AND status = 'pending';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'suggestion not found' USING ERRCODE = 'P0002';
  END IF;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'type', b.type,
    'data', b.data,
    'visible', b.visible,
    'order', b."order",
    'col_span', b.col_span,
    'row_span', b.row_span,
    'colSpan', b.col_span,
    'rowSpan', b.row_span,
    'mobile_order', b.mobile_order,
    'visible_on', b.visible_on
  ) ORDER BY b."order"), '[]'::jsonb)
  INTO v_prev
  FROM public.blocks b
  WHERE b.user_id = p_owner_id
    AND b.sub_site_id IS NULL
    AND b.board_index = v_sugg.board_index;

  UPDATE public.taste_suggestions
  SET previous_blocks = v_prev
  WHERE id = p_suggestion_id;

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
      LEAST(GREATEST(COALESCE((v_block->>'colSpan')::integer, (v_block->>'col_span')::integer, 1), 1), 4),
      LEAST(GREATEST(COALESCE((v_block->>'rowSpan')::integer, (v_block->>'row_span')::integer, 1), 1), 4),
      NULL,
      v_sugg.board_index
    );
  END LOOP;

  UPDATE public.taste_suggestions
  SET status = 'applied', resolved_at = now(), undone_at = NULL
  WHERE id = p_suggestion_id;
END;
$$;

REVOKE ALL ON FUNCTION public.apply_taste_suggestion(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.apply_taste_suggestion(uuid, uuid) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_taste_suggestion(uuid, uuid) TO service_role;

-- Restaura el snapshot guardado al aplicar. Solo si la sugerencia sigue applied
-- y hay previous_blocks.
CREATE OR REPLACE FUNCTION public.undo_taste_suggestion(p_suggestion_id uuid, p_owner_id uuid)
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
    AND status = 'applied'
    AND previous_blocks IS NOT NULL
    AND jsonb_typeof(previous_blocks) = 'array';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'suggestion undo not available' USING ERRCODE = 'P0002';
  END IF;

  DELETE FROM public.blocks
  WHERE user_id = p_owner_id
    AND sub_site_id IS NULL
    AND board_index = v_sugg.board_index;

  FOR v_block IN SELECT value FROM jsonb_array_elements(v_sugg.previous_blocks)
  LOOP
    v_i := v_i + 1;
    INSERT INTO public.blocks (user_id, type, data, visible, "order", col_span, row_span, sub_site_id, board_index, mobile_order, visible_on)
    VALUES (
      p_owner_id,
      v_block->>'type',
      COALESCE(v_block->'data', '{}'::jsonb),
      COALESCE((v_block->>'visible')::boolean, true),
      COALESCE((v_block->>'order')::integer, v_i),
      LEAST(GREATEST(COALESCE((v_block->>'col_span')::integer, (v_block->>'colSpan')::integer, 1), 1), 4),
      LEAST(GREATEST(COALESCE((v_block->>'row_span')::integer, (v_block->>'rowSpan')::integer, 1), 1), 4),
      NULL,
      v_sugg.board_index,
      CASE WHEN v_block->>'mobile_order' ~ '^[0-9]+$' THEN (v_block->>'mobile_order')::integer ELSE NULL END,
      COALESCE(v_block->>'visible_on', 'both')
    );
  END LOOP;

  UPDATE public.taste_suggestions
  SET status = 'pending', resolved_at = NULL, undone_at = now()
  WHERE id = p_suggestion_id;
END;
$$;

REVOKE ALL ON FUNCTION public.undo_taste_suggestion(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.undo_taste_suggestion(uuid, uuid) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.undo_taste_suggestion(uuid, uuid) TO service_role;
