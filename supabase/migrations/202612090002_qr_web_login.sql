-- Aurum Web QR Pairing Login (WhatsApp-Web Style)
-- Creates isolated qr_login_sessions table + SECURITY DEFINER RPCs.
-- No direct table access is granted to anon or authenticated clients.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS public.qr_login_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pair_code TEXT NOT NULL UNIQUE,
  claim_secret_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'claimed', 'expired')),
  approved_by UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  token_hash TEXT,
  device_label TEXT NOT NULL DEFAULT 'Web Tarayıcı',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '3 minutes')
);

CREATE INDEX IF NOT EXISTS idx_qr_login_sessions_expires
  ON public.qr_login_sessions (expires_at);

ALTER TABLE public.qr_login_sessions ENABLE ROW LEVEL SECURITY;

-- 1. Create QR login session from anonymous web client
CREATE OR REPLACE FUNCTION public.create_qr_login_session(
  p_device_label TEXT DEFAULT 'Web Tarayıcı'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_chars CONSTANT TEXT := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_code TEXT := '';
  v_secret TEXT;
  v_id UUID;
  v_expires TIMESTAMPTZ;
  i INT;
BEGIN
  DELETE FROM public.qr_login_sessions
  WHERE expires_at < NOW() - INTERVAL '30 minutes';

  LOOP
    v_code := '';
    FOR i IN 1..8 LOOP
      v_code := v_code || SUBSTR(v_chars, 1 + (get_byte(gen_random_bytes(1), 0) % LENGTH(v_chars)), 1);
    END LOOP;
    EXIT WHEN NOT EXISTS (
      SELECT 1 FROM public.qr_login_sessions WHERE pair_code = v_code
    );
  END LOOP;

  v_secret := encode(gen_random_bytes(16), 'hex');
  v_expires := NOW() + INTERVAL '3 minutes';

  INSERT INTO public.qr_login_sessions (
    pair_code,
    claim_secret_hash,
    device_label,
    expires_at
  )
  VALUES (
    v_code,
    encode(digest(v_secret, 'sha256'), 'hex'),
    COALESCE(NULLIF(TRIM(p_device_label), ''), 'Web Tarayıcı'),
    v_expires
  )
  RETURNING id INTO v_id;

  RETURN jsonb_build_object(
    'id', v_id,
    'pair_code', v_code,
    'claim_secret', v_secret,
    'expires_at', v_expires
  );
END;
$$;

-- 2. Poll and atomically claim an approved QR login session from web client
CREATE OR REPLACE FUNCTION public.claim_qr_login_session(
  p_id UUID,
  p_claim_secret TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_row public.qr_login_sessions%ROWTYPE;
  v_claimed UUID;
BEGIN
  IF p_id IS NULL OR p_claim_secret IS NULL OR LENGTH(TRIM(p_claim_secret)) = 0 THEN
    RETURN jsonb_build_object('status', 'invalid');
  END IF;

  SELECT *
  INTO v_row
  FROM public.qr_login_sessions
  WHERE id = p_id
    AND claim_secret_hash = encode(digest(p_claim_secret, 'sha256'), 'hex')
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'invalid');
  END IF;

  IF v_row.expires_at <= NOW() AND v_row.status = 'pending' THEN
    UPDATE public.qr_login_sessions
    SET status = 'expired'
    WHERE id = v_row.id;
    RETURN jsonb_build_object('status', 'expired');
  END IF;

  IF v_row.status = 'approved' AND v_row.token_hash IS NOT NULL THEN
    UPDATE public.qr_login_sessions
    SET status = 'claimed',
        token_hash = NULL
    WHERE id = v_row.id
      AND status = 'approved'
    RETURNING id INTO v_claimed;

    IF v_claimed IS NOT NULL THEN
      RETURN jsonb_build_object(
        'status', 'approved',
        'token_hash', v_row.token_hash
      );
    END IF;
  END IF;

  RETURN jsonb_build_object('status', v_row.status);
END;
$$;

-- 3. Authenticated mobile preview lookup before approving QR login
CREATE OR REPLACE FUNCTION public.get_qr_login_preview(
  p_id UUID DEFAULT NULL,
  p_pair_code TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_code TEXT;
  v_row public.qr_login_sessions%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Oturum gerekli';
  END IF;

  v_code := UPPER(REGEXP_REPLACE(COALESCE(p_pair_code, ''), '[^A-Za-z0-9]', '', 'g'));

  SELECT *
  INTO v_row
  FROM public.qr_login_sessions
  WHERE (p_id IS NOT NULL AND id = p_id)
     OR (LENGTH(v_code) > 0 AND pair_code = v_code)
  ORDER BY created_at DESC
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('found', FALSE);
  END IF;

  RETURN jsonb_build_object(
    'found', TRUE,
    'id', v_row.id,
    'pair_code', v_row.pair_code,
    'status', v_row.status,
    'device_label', v_row.device_label,
    'expires_at', v_row.expires_at,
    'expired', v_row.expires_at <= NOW()
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_qr_login_session(TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.claim_qr_login_session(UUID, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_qr_login_preview(UUID, TEXT) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.create_qr_login_session(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_qr_login_session(UUID, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_qr_login_preview(UUID, TEXT) TO authenticated;
