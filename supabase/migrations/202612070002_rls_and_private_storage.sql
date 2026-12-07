-- Aurum 2.0 Mandatory Row Level Security & Private Document Bucket

-- 1. Enable RLS on all user-owned tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recurring_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.asset_lots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.debts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.debt_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.goals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.goal_contributions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transaction_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- Profiles uses `id` as user_id
DROP POLICY IF EXISTS profiles_select_own ON public.profiles;
CREATE POLICY profiles_select_own ON public.profiles FOR SELECT USING (auth.uid() = id);
DROP POLICY IF EXISTS profiles_insert_own ON public.profiles;
CREATE POLICY profiles_insert_own ON public.profiles FOR INSERT WITH CHECK (auth.uid() = id);
DROP POLICY IF EXISTS profiles_update_own ON public.profiles;
CREATE POLICY profiles_update_own ON public.profiles FOR UPDATE USING (auth.uid() = id) WITH CHECK (auth.uid() = id);
DROP POLICY IF EXISTS profiles_delete_own ON public.profiles;
CREATE POLICY profiles_delete_own ON public.profiles FOR DELETE USING (auth.uid() = id);

-- Explicit SELECT, INSERT, UPDATE, DELETE policies on every user_id table
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'user_preferences', 'categories', 'accounts', 'recurring_transactions',
    'transactions', 'asset_lots', 'debts', 'debt_payments', 'goals',
    'goal_contributions', 'notes', 'documents', 'transaction_attachments', 'notifications'
  ]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I_select_own ON public.%I;', t, t);
    EXECUTE format('CREATE POLICY %I_select_own ON public.%I FOR SELECT USING (auth.uid() = user_id);', t, t);

    EXECUTE format('DROP POLICY IF EXISTS %I_insert_own ON public.%I;', t, t);
    EXECUTE format('CREATE POLICY %I_insert_own ON public.%I FOR INSERT WITH CHECK (auth.uid() = user_id);', t, t);

    EXECUTE format('DROP POLICY IF EXISTS %I_update_own ON public.%I;', t, t);
    EXECUTE format('CREATE POLICY %I_update_own ON public.%I FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);', t, t);

    EXECUTE format('DROP POLICY IF EXISTS %I_delete_own ON public.%I;', t, t);
    EXECUTE format('CREATE POLICY %I_delete_own ON public.%I FOR DELETE USING (auth.uid() = user_id);', t, t);
  END LOOP;
END $$;

-- 2. Private Document Storage Bucket (never public!)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'aurum-documents',
  'aurum-documents',
  FALSE,
  20971520, -- 20 MB
  ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic']
)
ON CONFLICT (id) DO UPDATE SET
  public = FALSE,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Storage Object RLS: every object must live under `<auth.uid()>/<doc_id>/<filename>`
DROP POLICY IF EXISTS aurum_docs_select_own ON storage.objects;
CREATE POLICY aurum_docs_select_own ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'aurum-documents' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS aurum_docs_insert_own ON storage.objects;
CREATE POLICY aurum_docs_insert_own ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'aurum-documents' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS aurum_docs_update_own ON storage.objects;
CREATE POLICY aurum_docs_update_own ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'aurum-documents' AND (storage.foldername(name))[1] = auth.uid()::text)
  WITH CHECK (bucket_id = 'aurum-documents' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS aurum_docs_delete_own ON storage.objects;
CREATE POLICY aurum_docs_delete_own ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'aurum-documents' AND (storage.foldername(name))[1] = auth.uid()::text);
