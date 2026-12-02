// ============================================================================
// GET /api/customer/quality-gates — Automated quality & security checks
// for a customer's website. Returns gate results without side effects.
// ============================================================================

import { requireUser } from '../_auth';
import {
  PagesContext,
  errorJson,
  handleOptions,
  jsonResponse,
  sanitizeText,
  checkRateLimit,
  rateLimitResponse,
  getClientIp,
} from '../_shared';
import {
  isMissingTableError,
  requireTenantOwnerAccess,
} from '../_tenantAccess';

export async function onRequestOptions(): Promise<Response> {
  return handleOptions();
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireUser(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  const rl = await checkRateLimit(env, `customer_api_quality_gates:${getClientIp(request)}`, 30, 60);
  if (!rl.allowed) return rateLimitResponse(rl, 'Quality gates rate limit exceeded. Please slow down.');

  const url = new URL(request.url);
  const websiteId = sanitizeText(url.searchParams.get('websiteId') || '', 120);
  if (!websiteId) return errorJson('websiteId is required.', 400);

  const access = await requireTenantOwnerAccess(env, auth.user, websiteId, [
    'business_owner',
    'business_manager',
  ]);
  if (!access.ok) return access.response;

  const parsed = access.parsed;

  const gates: Array<{
    id: string;
    name: string;
    category: 'security' | 'performance' | 'seo' | 'accessibility' | 'commerce';
    status: 'pass' | 'warn' | 'fail' | 'not_run';
    score: number;
    detail: string;
    remediation?: string;
  }> = [];

  // 1. SSL / HTTPS gate
  const sslStatus = parsed.sslStatus || 'pending';
  gates.push({
    id: 'ssl-https',
    name: 'SSL / HTTPS Certificate',
    category: 'security',
    status: sslStatus === 'active' ? 'pass' : sslStatus === 'provisioning' ? 'warn' : 'fail',
    score: sslStatus === 'active' ? 100 : sslStatus === 'provisioning' ? 50 : 0,
    detail: sslStatus === 'active'
      ? 'SSL certificate is active and HTTPS is enforced.'
      : sslStatus === 'provisioning'
      ? 'SSL certificate is being provisioned. DNS must be verified first.'
      : 'SSL certificate is not active. Connect and verify a custom domain first.',
    remediation: sslStatus !== 'active' ? 'Connect a custom domain and complete DNS verification.' : undefined,
  });

  // 2. Published status gate
  const published = parsed.status === 'published' || access.row.status === 'published';
  gates.push({
    id: 'website-published',
    name: 'Website Published',
    category: 'security',
    status: published ? 'pass' : 'warn',
    score: published ? 100 : 30,
    detail: published
      ? 'Website is live and publicly accessible.'
      : 'Website is still in draft/unpublished state. Publish to go live.',
    remediation: published ? undefined : 'Publish the website from the dashboard.',
  });

  // 3. Domain connection gate
  const hasDomain = Boolean(parsed.customDomain || parsed.custom_domain);
  gates.push({
    id: 'custom-domain',
    name: 'Custom Domain Connected',
    category: 'security',
    status: hasDomain ? 'pass' : 'warn',
    score: hasDomain ? 100 : 40,
    detail: hasDomain
      ? `Custom domain configured: ${parsed.customDomain || parsed.custom_domain}`
      : 'No custom domain connected. Using the default vijay-visuals subdomain.',
    remediation: hasDomain ? undefined : 'Connect a custom domain in the Domains section.',
  });

  // 4. Product catalogue gate (if ecommerce enabled)
  const modules: Record<string, boolean> = parsed.modules || {};
  const ecommerceEnabled = modules.ecommerce !== false;
  let productCount = 0;
  try {
    const pc = await env.DB.prepare(
      'SELECT COUNT(*) AS count FROM store_products WHERE website_id = ?'
    ).bind(websiteId).first<{ count: number }>();
    productCount = Number(pc?.count || 0);
  } catch {}

  gates.push({
    id: 'product-catalogue',
    name: 'Product Catalogue',
    category: 'commerce',
    status: ecommerceEnabled && productCount > 0 ? 'pass' : ecommerceEnabled ? 'warn' : 'pass',
    score: ecommerceEnabled ? (productCount > 0 ? 100 : productCount > 0 ? 100 : 20) : 100,
    detail: ecommerceEnabled
      ? productCount > 0
        ? `${productCount} product(s) listed in your store.`
        : 'Ecommerce is enabled but no products have been added yet.'
      : 'Ecommerce module is disabled. Product catalogue not required.',
    remediation: ecommerceEnabled && productCount === 0 ? 'Add products to your store catalogue.' : undefined,
  });

  // 5. GST / tax configuration gate
  const gstConfigured = Boolean(parsed.gstRegistrationStatus && parsed.gstRegistrationStatus !== 'NOT_REGISTERED');
  gates.push({
    id: 'gst-tax',
    name: 'GST / Tax Configuration',
    category: 'commerce',
    status: gstConfigured ? 'pass' : 'warn',
    score: gstConfigured ? 100 : 40,
    detail: gstConfigured
      ? 'GST registration status is configured.'
      : 'GST registration status is not set. Configure tax settings for compliant invoicing.',
    remediation: gstConfigured ? undefined : 'Set GST registration status in business settings.',
  });

  // 6. UPI / payment gateway gate
  const upiConfigured = Boolean(parsed.upiId);
  gates.push({
    id: 'payment-gateway',
    name: 'Payment Gateway (UPI / Razorpay)',
    category: 'commerce',
    status: upiConfigured ? 'pass' : 'warn',
    score: upiConfigured ? 100 : 30,
    detail: upiConfigured
      ? 'UPI ID is configured for customer payments.'
      : 'No UPI ID configured. Orders can still be placed via Cash on Delivery.',
    remediation: upiConfigured ? undefined : 'Add a UPI ID to enable digital payments.',
  });

  // 7. Mobile responsiveness gate (template-based)
  gates.push({
    id: 'mobile-responsive',
    name: 'Mobile Responsiveness',
    category: 'performance',
    status: 'pass',
    score: 100,
    detail: 'All Vijay Visuals templates are mobile-responsive by default.',
  });

  // 8. SEO basics gate
  const seoTitle = Boolean(parsed.seoTitle);
  const seoDesc = Boolean(parsed.seoDescription);
  gates.push({
    id: 'seo-basics',
    name: 'SEO Basics',
    category: 'seo',
    status: seoTitle && seoDesc ? 'pass' : 'warn',
    score: (seoTitle ? 50 : 0) + (seoDesc ? 50 : 0),
    detail: (seoTitle && seoDesc ? 'SEO title and meta description are configured.' : seoTitle ? 'SEO title is set; add a meta description.' : seoDesc ? 'Meta description is set; add an SEO title.' : 'SEO title and meta description are not configured.'),
    remediation: !(seoTitle && seoDesc) ? 'Add SEO title and meta description in business settings.' : undefined,
  });

  const overallPass = gates.every((g) => g.status !== 'fail');
  const overallScore = Math.round(gates.reduce((sum, g) => sum + g.score, 0) / gates.length);

  return jsonResponse({
    ok: true,
    websiteId,
    overall: {
      passed: overallPass,
      score: overallScore,
      totalGates: gates.length,
      passedGates: gates.filter((g) => g.status === 'pass').length,
      warningGates: gates.filter((g) => g.status === 'warn').length,
      failedGates: gates.filter((g) => g.status === 'fail').length,
    },
    gates,
  });
}
