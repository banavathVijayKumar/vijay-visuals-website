// ============================================================================
// GET /api/platform/pricing/hosting — Available Hosting Plans
// ============================================================================

import { PagesContext, errorJson, json } from '../../_shared';

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { env } = context;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  const rows = await env.DB.prepare(
    `SELECT plan_code, name, hosting_type, billing_cycle, storage_gb, bandwidth_gb,
            email_accounts_limit, databases_limit, ssl_included, backup_frequency,
            customer_initial_inr, customer_renewal_inr, is_active, exclusions_json
     FROM hosting_plans_catalog WHERE is_active = 1 ORDER BY customer_initial_inr ASC`
  ).all<{
    plan_code: string;
    name: string;
    hosting_type: string;
    billing_cycle: string;
    storage_gb: number;
    bandwidth_gb: number;
    email_accounts_limit: number;
    databases_limit: number;
    ssl_included: number;
    backup_frequency: string;
    customer_initial_inr: number;
    customer_renewal_inr: number;
    is_active: number;
    exclusions_json: string;
  }>();

  const plans = (rows.results || []).map((row: { plan_code: string; name: string; hosting_type: string; billing_cycle: string; storage_gb: number; bandwidth_gb: number; email_accounts_limit: number; databases_limit: number; ssl_included: number; backup_frequency: string; customer_initial_inr: number; customer_renewal_inr: number; is_active: number; exclusions_json: string }) => {
    let exclusions: string[] = [];
    try {
      exclusions = JSON.parse(row.exclusions_json || '[]');
    } catch {
      exclusions = [];
    }
    return {
      planCode: row.plan_code,
      name: row.name,
      hostingType: row.hosting_type,
      billingCycle: row.billing_cycle,
      storageGb: row.storage_gb,
      bandwidthGb: row.bandwidth_gb,
      emailAccountsLimit: row.email_accounts_limit,
      databasesLimit: row.databases_limit,
      sslIncluded: Boolean(row.ssl_included),
      backupFrequency: row.backup_frequency,
      priceInitialInr: row.customer_initial_inr,
      priceRenewalInr: row.customer_renewal_inr,
      active: Boolean(row.is_active),
      exclusions,
    };
  });

  return json({
    plans,
    notice: 'Hosting is optional and billed separately from website development. Renewal pricing shown is indicative.',
  });
}