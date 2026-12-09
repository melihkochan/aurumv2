-- Additive Account Bank Card Sleeve Columns (deadlock-free standalone re-run)
ALTER TABLE public.accounts
  ADD COLUMN IF NOT EXISTS card_color TEXT,
  ADD COLUMN IF NOT EXISTS bank_name TEXT,
  ADD COLUMN IF NOT EXISTS holder_name TEXT,
  ADD COLUMN IF NOT EXISTS last4 TEXT,
  ADD COLUMN IF NOT EXISTS expiry TEXT,
  ADD COLUMN IF NOT EXISTS iban TEXT;
