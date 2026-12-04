// ============================================================================
// TEMPORARY: Confirm Owner user email and set password
// ============================================================================

import { PagesContext, jsonResponse } from '../_shared';
import { provisionVerifiedCustomer } from './_supabaseAdmin';

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { env } = context;

  const result = await provisionVerifiedCustomer(env, {
    email: 'vk66278@gmail.com',
    password: 'Owner@123',
    fullName: 'Vijay Kumar',
    phone: '',
  });

  return jsonResponse(result, result.ok ? 200 : (result.status || 500));
}