-- Aurum v3.1 Migration: Card Colors, Vault PIN Lock, Active Devices, Shared Debt Rooms & Live Realtime
-- Idempotent & additive. Safe to re-run in Supabase SQL Editor.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Account Card Brand Color & Bank Card Sleeve Metadata + Vault PIN Hash
ALTER TABLE public.accounts
  ADD COLUMN IF NOT EXISTS card_color TEXT,
  ADD COLUMN IF NOT EXISTS bank_name TEXT,
  ADD COLUMN IF NOT EXISTS holder_name TEXT,
  ADD COLUMN IF NOT EXISTS last4 TEXT,
  ADD COLUMN IF NOT EXISTS expiry TEXT,
  ADD COLUMN IF NOT EXISTS iban TEXT;

ALTER TABLE public.user_preferences
  ADD COLUMN IF NOT EXISTS vault_pin_hash TEXT;

-- 2. Connected / Active Devices (Web + Mobile sessions visibility & remote sign-out)
CREATE TABLE IF NOT EXISTS public.active_devices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  device_key TEXT NOT NULL,
  device_label TEXT NOT NULL,
  platform TEXT NOT NULL CHECK (platform IN ('web', 'ios', 'android')),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, device_key)
);

CREATE INDEX IF NOT EXISTS idx_active_devices_user ON public.active_devices (user_id, last_seen_at DESC);

ALTER TABLE public.active_devices ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS active_devices_select_own ON public.active_devices;
CREATE POLICY active_devices_select_own ON public.active_devices
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS active_devices_insert_own ON public.active_devices;
CREATE POLICY active_devices_insert_own ON public.active_devices
  FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS active_devices_update_own ON public.active_devices;
CREATE POLICY active_devices_update_own ON public.active_devices
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS active_devices_delete_own ON public.active_devices;
CREATE POLICY active_devices_delete_own ON public.active_devices
  FOR DELETE USING (auth.uid() = user_id);

-- 3. Shared Debt / Installment Rooms (Ortak Borç & Taksit Alanları)
CREATE TABLE IF NOT EXISTS public.shared_rooms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  unit TEXT NOT NULL DEFAULT 'TRY',
  target_amount NUMERIC NOT NULL DEFAULT 0,
  invite_code TEXT NOT NULL UNIQUE,
  passcode_hash TEXT,
  require_approval BOOLEAN NOT NULL DEFAULT TRUE,
  accent_color TEXT NOT NULL DEFAULT '#D6BD8A',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.shared_room_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id UUID NOT NULL REFERENCES public.shared_rooms(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL DEFAULT 'Üye',
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('leader', 'member')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  can_add_entries BOOLEAN NOT NULL DEFAULT FALSE,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (room_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.shared_room_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id UUID NOT NULL REFERENCES public.shared_rooms(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  author_name TEXT NOT NULL,
  title TEXT NOT NULL,
  amount NUMERIC NOT NULL DEFAULT 0,
  occurred_on DATE NOT NULL DEFAULT CURRENT_DATE,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_shared_room_members_user ON public.shared_room_members (user_id, room_id);
CREATE INDEX IF NOT EXISTS idx_shared_room_entries_room ON public.shared_room_entries (room_id, occurred_on DESC);

-- Non-recursive helper for RLS policies
CREATE OR REPLACE FUNCTION public.is_shared_room_member(
  p_room_id UUID,
  p_require_approved BOOLEAN DEFAULT TRUE
)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.shared_rooms r
    WHERE r.id = p_room_id AND r.owner_id = auth.uid()
  )
  OR EXISTS (
    SELECT 1
    FROM public.shared_room_members m
    WHERE m.room_id = p_room_id
      AND m.user_id = auth.uid()
      AND (NOT p_require_approved OR m.status = 'approved')
  );
$$;

CREATE OR REPLACE FUNCTION public.can_write_shared_room_entries(p_room_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.shared_rooms r
    WHERE r.id = p_room_id AND r.owner_id = auth.uid()
  )
  OR EXISTS (
    SELECT 1
    FROM public.shared_room_members m
    WHERE m.room_id = p_room_id
      AND m.user_id = auth.uid()
      AND m.status = 'approved'
      AND (m.role = 'leader' OR m.can_add_entries = TRUE)
  );
$$;

REVOKE ALL ON FUNCTION public.is_shared_room_member(UUID, BOOLEAN) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.can_write_shared_room_entries(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_shared_room_member(UUID, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_write_shared_room_entries(UUID) TO authenticated;

ALTER TABLE public.shared_rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shared_room_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shared_room_entries ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS shared_rooms_select ON public.shared_rooms;
CREATE POLICY shared_rooms_select ON public.shared_rooms
  FOR SELECT USING (auth.uid() = owner_id OR public.is_shared_room_member(id, FALSE));

DROP POLICY IF EXISTS shared_rooms_insert ON public.shared_rooms;
CREATE POLICY shared_rooms_insert ON public.shared_rooms
  FOR INSERT WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS shared_rooms_update ON public.shared_rooms;
CREATE POLICY shared_rooms_update ON public.shared_rooms
  FOR UPDATE USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS shared_rooms_delete ON public.shared_rooms;
CREATE POLICY shared_rooms_delete ON public.shared_rooms
  FOR DELETE USING (auth.uid() = owner_id);

DROP POLICY IF EXISTS shared_room_members_select ON public.shared_room_members;
CREATE POLICY shared_room_members_select ON public.shared_room_members
  FOR SELECT USING (user_id = auth.uid() OR public.is_shared_room_member(room_id, TRUE));

DROP POLICY IF EXISTS shared_room_members_insert ON public.shared_room_members;
CREATE POLICY shared_room_members_insert ON public.shared_room_members
  FOR INSERT WITH CHECK (
    EXISTS (SELECT 1 FROM public.shared_rooms r WHERE r.id = room_id AND r.owner_id = auth.uid())
  );

DROP POLICY IF EXISTS shared_room_members_update ON public.shared_room_members;
CREATE POLICY shared_room_members_update ON public.shared_room_members
  FOR UPDATE USING (
    EXISTS (SELECT 1 FROM public.shared_rooms r WHERE r.id = room_id AND r.owner_id = auth.uid())
  );

DROP POLICY IF EXISTS shared_room_members_delete ON public.shared_room_members;
CREATE POLICY shared_room_members_delete ON public.shared_room_members
  FOR DELETE USING (
    user_id = auth.uid()
    OR EXISTS (SELECT 1 FROM public.shared_rooms r WHERE r.id = room_id AND r.owner_id = auth.uid())
  );

DROP POLICY IF EXISTS shared_room_entries_select ON public.shared_room_entries;
CREATE POLICY shared_room_entries_select ON public.shared_room_entries
  FOR SELECT USING (public.is_shared_room_member(room_id, TRUE));

DROP POLICY IF EXISTS shared_room_entries_insert ON public.shared_room_entries;
CREATE POLICY shared_room_entries_insert ON public.shared_room_entries
  FOR INSERT WITH CHECK (
    auth.uid() = author_id
    AND public.can_write_shared_room_entries(room_id)
  );

DROP POLICY IF EXISTS shared_room_entries_delete ON public.shared_room_entries;
CREATE POLICY shared_room_entries_delete ON public.shared_room_entries
  FOR DELETE USING (
    author_id = auth.uid()
    OR EXISTS (SELECT 1 FROM public.shared_rooms r WHERE r.id = room_id AND r.owner_id = auth.uid())
  );

-- Join shared room via invite code + optional passcode
CREATE OR REPLACE FUNCTION public.join_shared_room(
  p_invite_code TEXT,
  p_passcode TEXT DEFAULT NULL,
  p_display_name TEXT DEFAULT 'Üye'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_code TEXT := UPPER(REGEXP_REPLACE(COALESCE(p_invite_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v_room public.shared_rooms%ROWTYPE;
  v_status TEXT;
  v_can_add BOOLEAN;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Katılmak için önce giriş yapmalısın.');
  END IF;
  IF LENGTH(v_code) = 0 THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Davet kodu gerekli.');
  END IF;

  SELECT * INTO v_room
  FROM public.shared_rooms
  WHERE UPPER(REGEXP_REPLACE(invite_code, '[^A-Za-z0-9]', '', 'g')) = v_code
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Bu davet koduna ait ortak borç alanı bulunamadı.');
  END IF;

  IF v_room.passcode_hash IS NOT NULL AND LENGTH(v_room.passcode_hash) > 0 THEN
    IF p_passcode IS NULL OR encode(digest(TRIM(p_passcode), 'sha256'), 'hex') <> v_room.passcode_hash THEN
      RETURN jsonb_build_object('ok', FALSE, 'error', 'Grup şifresi hatalı.');
    END IF;
  END IF;

  IF v_room.owner_id = v_uid THEN
    RETURN jsonb_build_object('ok', TRUE, 'room_id', v_room.id, 'status', 'approved');
  END IF;

  v_status := CASE WHEN v_room.require_approval THEN 'pending' ELSE 'approved' END;
  v_can_add := NOT v_room.require_approval;

  INSERT INTO public.shared_room_members (room_id, user_id, display_name, role, status, can_add_entries)
  VALUES (v_room.id, v_uid, COALESCE(NULLIF(TRIM(p_display_name), ''), 'Üye'), 'member', v_status, v_can_add)
  ON CONFLICT (room_id, user_id) DO UPDATE
    SET display_name = COALESCE(NULLIF(TRIM(p_display_name), ''), public.shared_room_members.display_name);

  RETURN jsonb_build_object(
    'ok', TRUE,
    'room_id', v_room.id,
    'title', v_room.title,
    'status', v_status
  );
END;
$$;

REVOKE ALL ON FUNCTION public.join_shared_room(TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.join_shared_room(TEXT, TEXT, TEXT) TO authenticated;

-- 4. Enable Live Realtime updates across user tables & shared rooms (idempotent)
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'accounts',
    'transactions',
    'asset_lots',
    'debts',
    'debt_payments',
    'goals',
    'notes',
    'documents',
    'transaction_attachments',
    'watchlist_items',
    'active_devices',
    'shared_rooms',
    'shared_room_members',
    'shared_room_entries'
  ]
  LOOP
    IF NOT EXISTS (
      SELECT 1
      FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = t
    ) THEN
      BEGIN
        EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
      EXCEPTION WHEN duplicate_object THEN
        NULL;
      END;
    END IF;
  END LOOP;
END $$;
