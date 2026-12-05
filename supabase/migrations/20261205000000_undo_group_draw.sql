CREATE OR REPLACE FUNCTION public.undo_group_draw(p_group_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'No autenticado';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.groups
    WHERE id = p_group_id AND admin_id = v_user_id AND is_drawn = TRUE
  ) THEN
    RAISE EXCEPTION 'No tienes permiso para deshacer este sorteo o el grupo no está sorteado';
  END IF;

  DELETE FROM public.messages WHERE group_id = p_group_id;

  UPDATE public.wishlist_items
  SET is_claimed = FALSE, claimed_by = NULL
  WHERE group_id = p_group_id;

  DELETE FROM public.assignments WHERE group_id = p_group_id;

  UPDATE public.groups
  SET is_drawn = FALSE, is_revealed = FALSE
  WHERE id = p_group_id;
END;
$$;

REVOKE ALL ON FUNCTION public.undo_group_draw(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.undo_group_draw(UUID) TO authenticated;
