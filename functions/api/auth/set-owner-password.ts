// ============================================================================
// TEMPORARY: Set password for Owner user
// ============================================================================

import { PagesContext, jsonResponse } from '../_shared';
import { getSupabaseAdminConfig, createSupabaseAdminClient } from './_supabaseAdmin';

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { env } = context;

  const config = getSupabaseAdminConfig(env);
  if (!config) {
    return jsonResponse({ error: 'Admin config not available' }, 500);
  }

  const client = createSupabaseAdminClient(config);
  
  // Update the original Owner user's password
  const { data, error } = await client.auth.admin.updateUserById(
    'e97381a6-a2e2-45ef-9e55-0ac56f9d35f9',
    { password: 'Owner@123', email_confirm: true }
  );
  
  if (error) {
    return jsonResponse({ error: error.message }, 500);
  }

  return jsonResponse({ ok: true, user: data.user });
}