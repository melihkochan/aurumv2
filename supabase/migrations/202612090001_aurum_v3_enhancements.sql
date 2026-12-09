-- Aurum 3.0 Enhancements Migration (Idempotent & Additive)
-- Adds expense subcategories/line_items, debt_payments portfolio source linking,
-- custom_subcategories preferences, and personal Film/Series watchlist table with RLS.

-- 1. Transactions: subcategory & itemized line items
ALTER TABLE public.transactions
  ADD COLUMN IF NOT EXISTS subcategory TEXT,
  ADD COLUMN IF NOT EXISTS line_items JSONB;

-- 2. Debt Payments: track whether paid from portfolio gold/FX, bank account, or none
ALTER TABLE public.debt_payments
  ADD COLUMN IF NOT EXISTS payment_source TEXT NOT NULL DEFAULT 'none' CHECK (payment_source IN ('none', 'account', 'portfolio')),
  ADD COLUMN IF NOT EXISTS linked_lot_id TEXT;

-- 3. User Preferences: custom expense subcategories per category
ALTER TABLE public.user_preferences
  ADD COLUMN IF NOT EXISTS custom_subcategories JSONB;

-- 4. Watchlist Items (Film & Dizi Takip Listesi)
CREATE TABLE IF NOT EXISTS public.watchlist_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  client_id TEXT NOT NULL,
  title TEXT NOT NULL,
  media_type TEXT NOT NULL CHECK (media_type IN ('movie', 'series')),
  status TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned', 'watching', 'watched')),
  rating INT CHECK (rating IS NULL OR rating BETWEEN 1 AND 5),
  year TEXT,
  poster_url TEXT,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, client_id)
);

CREATE INDEX IF NOT EXISTS idx_watchlist_user_status ON public.watchlist_items (user_id, status, updated_at DESC);

ALTER TABLE public.watchlist_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS watchlist_items_select_own ON public.watchlist_items;
CREATE POLICY watchlist_items_select_own ON public.watchlist_items
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS watchlist_items_insert_own ON public.watchlist_items;
CREATE POLICY watchlist_items_insert_own ON public.watchlist_items
  FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS watchlist_items_update_own ON public.watchlist_items;
CREATE POLICY watchlist_items_update_own ON public.watchlist_items
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS watchlist_items_delete_own ON public.watchlist_items;
CREATE POLICY watchlist_items_delete_own ON public.watchlist_items
  FOR DELETE USING (auth.uid() = user_id);

DROP TRIGGER IF EXISTS trg_watchlist_items_updated_at ON public.watchlist_items;
CREATE TRIGGER trg_watchlist_items_updated_at
  BEFORE UPDATE ON public.watchlist_items
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
