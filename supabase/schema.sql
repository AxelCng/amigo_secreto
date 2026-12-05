-- ============================================================
-- Amigo Secreto - Schema SQL para Supabase
-- Ejecutá todo este script en: Supabase Dashboard -> SQL Editor
-- ============================================================

-- 1. Tabla de perfiles
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
  username TEXT UNIQUE NOT NULL,
  display_name TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Trigger para crear el perfil automáticamente al registrarse
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, username, display_name)
  VALUES (
    NEW.id,
    SPLIT_PART(NEW.email, '@', 1),
    COALESCE(NEW.raw_user_meta_data->>'display_name', SPLIT_PART(NEW.email, '@', 1))
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 2. Tabla de grupos
CREATE TABLE IF NOT EXISTS public.groups (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  budget DECIMAL(10,2),
  event_date DATE,
  invite_code TEXT UNIQUE NOT NULL,
  admin_id UUID REFERENCES public.profiles(id) NOT NULL,
  is_drawn BOOLEAN DEFAULT FALSE,
  is_revealed BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Miembros del grupo
CREATE TABLE IF NOT EXISTS public.group_members (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  group_id UUID REFERENCES public.groups(id) ON DELETE CASCADE NOT NULL,
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  joined_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(group_id, user_id)
);

-- 4. Asignaciones del sorteo (SECRETO)
CREATE TABLE IF NOT EXISTS public.assignments (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  group_id UUID REFERENCES public.groups(id) ON DELETE CASCADE NOT NULL,
  giver_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  receiver_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(group_id, giver_id)
);

-- 5. Lista de deseos (Wishlist)
CREATE TABLE IF NOT EXISTS public.wishlist_items (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  group_id UUID REFERENCES public.groups(id) ON DELETE CASCADE NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  url TEXT,
  price DECIMAL(10,2),
  is_claimed BOOLEAN DEFAULT FALSE,
  claimed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 6. Seguimiento de regalo (privado para quien regala)
CREATE TABLE IF NOT EXISTS public.gift_tracking (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  assignment_id UUID REFERENCES public.assignments(id) ON DELETE CASCADE UNIQUE NOT NULL,
  gift_description TEXT,
  status TEXT DEFAULT 'planning' CHECK (status IN ('planning', 'bought', 'wrapped', 'delivered')),
  notes TEXT,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 7. Mensajes anónimos (bidireccionales)
CREATE TABLE IF NOT EXISTS public.messages (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  group_id UUID REFERENCES public.groups(id) ON DELETE CASCADE NOT NULL,
  sender_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  receiver_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  content TEXT NOT NULL,
  is_anonymous BOOLEAN DEFAULT TRUE,
  is_from_receiver BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Migración segura si la tabla messages ya existía
ALTER TABLE public.messages
  ADD COLUMN IF NOT EXISTS is_from_receiver BOOLEAN DEFAULT FALSE;

-- Función segura para responder a tu amigo secreto sin revelar su identidad
CREATE OR REPLACE FUNCTION public.reply_to_secret_santa(
  p_group_id UUID,
  p_content TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_giver_id UUID;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'No autenticado';
  END IF;

  IF p_content IS NULL OR LENGTH(TRIM(p_content)) = 0 THEN
    RAISE EXCEPTION 'El mensaje no puede estar vacío';
  END IF;

  SELECT giver_id INTO v_giver_id
  FROM public.assignments
  WHERE group_id = p_group_id AND receiver_id = v_user_id
  LIMIT 1;

  IF v_giver_id IS NULL THEN
    RAISE EXCEPTION 'No se encontró tu amigo secreto en este grupo';
  END IF;

  INSERT INTO public.messages (
    group_id,
    sender_id,
    receiver_id,
    content,
    is_anonymous,
    is_from_receiver
  )
  VALUES (
    p_group_id,
    v_user_id,
    v_giver_id,
    TRIM(p_content),
    FALSE,
    TRUE
  );
END;
$$;

-- Deshacer un sorteo de forma atómica; solo el admin puede ejecutarlo.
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

-- ============================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wishlist_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gift_tracking ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;

-- Profiles: todos los autenticados pueden ver perfiles y editar el propio
CREATE POLICY "Profiles visibles para autenticados"
  ON public.profiles FOR SELECT TO authenticated USING (true);
CREATE POLICY "Editar propio perfil"
  ON public.profiles FOR UPDATE TO authenticated USING (auth.uid() = id);

-- Groups: miembros o cualquiera buscando por invite_code puede ver; admin puede actualizar
CREATE POLICY "Grupos visibles para autenticados"
  ON public.groups FOR SELECT TO authenticated USING (true);
CREATE POLICY "Crear grupos"
  ON public.groups FOR INSERT TO authenticated WITH CHECK (auth.uid() = admin_id);
CREATE POLICY "Admin actualiza grupo"
  ON public.groups FOR UPDATE TO authenticated USING (auth.uid() = admin_id);
CREATE POLICY "Admin elimina grupo"
  ON public.groups FOR DELETE TO authenticated USING (auth.uid() = admin_id);

-- Group Members: miembros del grupo pueden ver y unirse
CREATE POLICY "Ver miembros"
  ON public.group_members FOR SELECT TO authenticated USING (true);
CREATE POLICY "Unirse a grupo"
  ON public.group_members FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

-- Assignments:
-- Cada usuario solo ve a quién le toca regalar (giver_id) O todo cuando el grupo fue revelado
CREATE POLICY "Ver propia asignacion o si fue revelado"
  ON public.assignments FOR SELECT TO authenticated
  USING (
    auth.uid() = giver_id
    OR EXISTS (
      SELECT 1 FROM public.groups g
      WHERE g.id = group_id AND g.is_revealed = true
    )
  );

-- Solo el admin del grupo puede insertar las asignaciones del sorteo
CREATE POLICY "Admin crea asignaciones"
  ON public.assignments FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.groups g
      WHERE g.id = group_id AND g.admin_id = auth.uid()
    )
  );

-- Wishlist: miembros del grupo pueden ver; el dueño crea/borra;
-- dueño o amigo secreto puede actualizar (para marcar como reclamado)
CREATE POLICY "Ver wishlists del grupo"
  ON public.wishlist_items FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.group_members gm
      WHERE gm.group_id = wishlist_items.group_id AND gm.user_id = auth.uid()
    )
  );
CREATE POLICY "Crear item en wishlist propia"
  ON public.wishlist_items FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Actualizar wishlist propia o reclamar"
  ON public.wishlist_items FOR UPDATE TO authenticated
  USING (
    auth.uid() = user_id
    OR EXISTS (
      SELECT 1 FROM public.assignments a
      WHERE a.group_id = wishlist_items.group_id
        AND a.giver_id = auth.uid()
        AND a.receiver_id = wishlist_items.user_id
    )
  );
CREATE POLICY "Borrar item de wishlist propia"
  ON public.wishlist_items FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

-- Gift tracking: 100% privado del giver
CREATE POLICY "Ver propio tracking"
  ON public.gift_tracking FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.assignments a
      WHERE a.id = gift_tracking.assignment_id AND a.giver_id = auth.uid()
    )
  );
CREATE POLICY "Crear propio tracking"
  ON public.gift_tracking FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.assignments a
      WHERE a.id = gift_tracking.assignment_id AND a.giver_id = auth.uid()
    )
  );
CREATE POLICY "Actualizar propio tracking"
  ON public.gift_tracking FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.assignments a
      WHERE a.id = gift_tracking.assignment_id AND a.giver_id = auth.uid()
    )
  );

-- Messages: solo sender y receiver ven sus mensajes
CREATE POLICY "Ver mensajes propios"
  ON public.messages FOR SELECT TO authenticated
  USING (auth.uid() = sender_id OR auth.uid() = receiver_id);
CREATE POLICY "Enviar mensajes"
  ON public.messages FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = sender_id);
