-- Aurum 2.1 Additive Migration: Align Private Storage RLS to `<user_id>/documents/<doc_id>/<filename>`
-- Non-destructive policy update on storage.objects only.

DROP POLICY IF EXISTS aurum_docs_select_own ON storage.objects;
CREATE POLICY aurum_docs_select_own ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'aurum-documents'
    AND (storage.foldername(name))[1] = auth.uid()::text
    AND (storage.foldername(name))[2] = 'documents'
  );

DROP POLICY IF EXISTS aurum_docs_insert_own ON storage.objects;
CREATE POLICY aurum_docs_insert_own ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'aurum-documents'
    AND (storage.foldername(name))[1] = auth.uid()::text
    AND (storage.foldername(name))[2] = 'documents'
  );

DROP POLICY IF EXISTS aurum_docs_update_own ON storage.objects;
CREATE POLICY aurum_docs_update_own ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'aurum-documents'
    AND (storage.foldername(name))[1] = auth.uid()::text
    AND (storage.foldername(name))[2] = 'documents'
  )
  WITH CHECK (
    bucket_id = 'aurum-documents'
    AND (storage.foldername(name))[1] = auth.uid()::text
    AND (storage.foldername(name))[2] = 'documents'
  );

DROP POLICY IF EXISTS aurum_docs_delete_own ON storage.objects;
CREATE POLICY aurum_docs_delete_own ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'aurum-documents'
    AND (storage.foldername(name))[1] = auth.uid()::text
    AND (storage.foldername(name))[2] = 'documents'
  );
