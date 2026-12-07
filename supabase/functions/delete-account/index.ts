// Supabase Edge Function: delete-account
// Deletes all private user documents from Storage, then deletes the authenticated user cleanly.
// Service role key lives ONLY in Supabase Edge Function secrets, never in the mobile app.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const authHeader = req.headers.get('Authorization') ?? '';

  if (!supabaseUrl || !anonKey || !serviceKey || !authHeader) {
    return new Response(JSON.stringify({ error: 'Missing server configuration or Authorization header' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: userData, error: userErr } = await userClient.auth.getUser();
  if (userErr || !userData.user) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const adminClient = createClient(supabaseUrl, serviceKey);
  const userId = userData.user.id;

  // 1. Remove user's private storage objects under `<userId>/`
  const { data: docs } = await adminClient
    .from('documents')
    .select('storage_path')
    .eq('user_id', userId);

  const paths = (docs ?? [])
    .map((d: { storage_path: string | null }) => d.storage_path)
    .filter((p): p is string => Boolean(p));

  if (paths.length > 0) {
    await adminClient.storage.from('aurum-documents').remove(paths);
  }

  // 2. Delete auth user (ON DELETE CASCADE removes all relational rows)
  const { error: delErr } = await adminClient.auth.admin.deleteUser(userId);
  if (delErr) {
    return new Response(JSON.stringify({ error: delErr.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  return new Response(JSON.stringify({ deleted: true }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
});
