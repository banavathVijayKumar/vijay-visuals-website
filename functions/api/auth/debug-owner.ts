// ============================================================================
// TEMPORARY: Debug Owner user status
// ============================================================================

import { PagesContext, jsonResponse } from '../_shared';
import { getSupabaseAdminConfig, createSupabaseAdminClient } from './_supabaseAdmin';

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { env } = context;

  const config = getSupabaseAdminConfig(env);
  if (!config) {
    return jsonResponse({ error: 'Admin config not available' }, 500);
  }

  const client = createSupabaseAdminClient(config);
  
  // List users to find Owner
  const { data, error } = await client.auth.admin.listUsers({ page: 1, perPage: 100 });
  
  if (error) {
    return jsonResponse({ error: error.message }, 500);
  }

  const ownerUsers = data.users.filter(u => u.email === 'vk66278@gmail.com');
  
  return jsonResponse({ 
    totalUsers: data.users.length,
    ownerUsers: ownerUsers.map(u => ({
      id: u.id,
      email: u.email,
      emailConfirmedAt: u.email_confirmed_at,
      confirmedAt: u.confirmed_at,
      createdAt: u.created_at,
      userMetadata: u.user_metadata,
      appMetadata: u.app_metadata,
      identities: u.identities
    }))
  });
}