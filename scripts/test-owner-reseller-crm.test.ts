// ============================================================================
// VIJAY VISUALS — OWNER RESELLER CRM & OFFLINE SALES TEST SUITE
// Verifies all 8 business requirements end-to-end against real SQLite D1:
// 1. Lead management (all self-registered, unpaid, partial, paid, abandoned, filters/search/sort)
// 2. Contact management, valid phone/WhatsApp gating, consent & call history
// 3. Business info collection + overwrite confirmation (409 CONFIRM_OVERWRITE_REQUIRED)
// 4. 49-template catalog + custom pricing + duplicate website/deal prevention (409)
// 5. Partial & full offline Cash/UPI payments -> balance -> genuine invoice -> entitlement
// 6. Preview approval + delivery publish gate (blocks unapproved 409 & unpaid 402)
// 7. Accurate 9 Owner Reports (never counting pending/unpaid as revenue)
// 8. Strict Owner-only auth (401/403), audit logging, and responsive UI checks
// ============================================================================

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  onRequestGet as getCrm,
  onRequestPost as postCrm,
} from '../functions/api/platform-owner/reseller-crm';
import { onRequestPost as postResellerStudio } from '../functions/api/platform-owner/reseller-studio';
import { onRequestPost as postOfflinePayment } from '../functions/api/platform-owner/offline-payments';
import { onRequestPatch as patchOfflinePayment } from '../functions/api/platform-owner/offline-payments/[id]';
import { onRequestGet as getCustomerDashboard } from '../functions/api/customer/dashboard';
import type { CloudflareEnv, D1Database, PagesContext } from '../functions/api/_shared';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

function createInMemoryD1(): { db: DatabaseSync; d1: D1Database } {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec(fs.readFileSync(path.join(root, 'cloudflare', 'd1', 'schema.sql'), 'utf8'));
  const migrationsDir = path.join(root, 'cloudflare', 'd1', 'migrations');
  for (const file of fs.readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort()) {
    db.exec(fs.readFileSync(path.join(migrationsDir, file), 'utf8'));
  }

  const d1: D1Database = {
    prepare(sql: string) {
      let values: unknown[] = [];
      return {
        bind(...bound: unknown[]) {
          values = bound.map((v) => (v === undefined ? null : v));
          return this;
        },
        async first<T = unknown>(col?: string): Promise<T | null> {
          const row = db.prepare(sql).get(...(values as any[])) as Record<string, unknown> | undefined;
          if (!row) return null;
          return col ? (row[col] as T) : (row as T);
        },
        async all<T = unknown>() {
          return { results: db.prepare(sql).all(...(values as any[])) as T[], success: true };
        },
        async run() {
          const info = db.prepare(sql).run(...(values as any[]));
          return {
            success: true,
            meta: { changes: Number(info.changes), last_row_id: Number(info.lastInsertRowid) },
          };
        },
      } as any;
    },
    async exec(sql: string) {
      db.exec(sql);
    },
  } as D1Database;

  return { db, d1 };
}

function makeEnv(d1: D1Database): CloudflareEnv {
  return {
    DB: d1,
    SUPABASE_URL: 'https://supabase.invalid',
    SUPABASE_ANON_KEY: 'anon-test-key',
    SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_local_mock_service_role_key_1234567890',
    CF_PAGES_BRANCH: 'main',
    RAZORPAY_KEY_ID: 'rzp_test_local',
    RAZORPAY_KEY_SECRET: 'test_secret',
  } as CloudflareEnv;
}

describe('Owner Reseller CRM & Offline Website Sales', () => {
  let db: DatabaseSync;
  let env: CloudflareEnv;
  let originalFetch: typeof globalThis.fetch;
  let tokens: Record<string, { id: string; email: string; role: string }>;

  beforeEach(() => {
    const setup = createInMemoryD1();
    db = setup.db;
    env = makeEnv(setup.d1);
    tokens = {
      tok_owner: { id: 'owner_uid', email: 'vk66278@gmail.com', role: 'admin' },
      tok_super: { id: 'super_uid', email: 'super@example.invalid', role: 'super_admin' },
      tok_cust_a: { id: 'cust_unpaid', email: 'unpaid@shop.invalid', role: 'customer' },
      tok_cust_b: { id: 'cust_partial', email: 'partial@shop.invalid', role: 'customer' },
    };
    originalFetch = globalThis.fetch;
    const invitedUsers: Array<Record<string, any>> = [];
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      const url = String(input);
      const auth = new Headers(init?.headers || {}).get('Authorization') || '';
      const tok = auth.replace(/^Bearer\s+/i, '');
      const u = tokens[tok];
      if (url.includes('/auth/v1/admin/users')) {
        return new Response(JSON.stringify({ users: invitedUsers }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/auth/v1/invite')) {
        const body = init?.body ? JSON.parse(String(init.body)) : {};
        const uid = `supa_inv_${invitedUsers.length + 1}`;
        const created = {
          id: uid,
          email: String(body.email || '').toLowerCase(),
          email_confirmed_at: null,
          user_metadata: body.data || {},
        };
        invitedUsers.push(created);
        return new Response(JSON.stringify(created), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/auth/v1/user')) {
        if (!u) return new Response('{}', { status: 401 });
        return new Response(
          JSON.stringify({ id: u.id, email: u.email, user_metadata: { full_name: u.email } }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/rest/v1/profiles')) {
        if (!u) return new Response('{}', { status: 401 });
        return new Response(
          JSON.stringify([{ id: u.id, full_name: u.email, role: u.role }]),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response('{}', { status: 500 });
    }) as typeof fetch;

    db.exec(`
      INSERT OR REPLACE INTO platform_owner (singleton_id, user_id, email, full_name, title, status)
      VALUES (1, 'owner_uid', 'vk66278@gmail.com', 'Vijay Kumar Banavath', 'Founder', 'active');

      INSERT OR REPLACE INTO vv_users (id, auth_provider, auth_subject, email, full_name, role, status, created_at, updated_at)
      VALUES
        ('owner_uid', 'supabase', 'owner_uid', 'vk66278@gmail.com', 'Vijay Owner', 'admin', 'active', datetime('now'), datetime('now')),
        ('cust_unpaid', 'supabase', 'cust_unpaid', 'unpaid@shop.invalid', 'Raju Unpaid', 'customer', 'active', datetime('now'), datetime('now')),
        ('cust_partial', 'supabase', 'cust_partial', 'partial@shop.invalid', 'Sita Partial', 'customer', 'active', datetime('now'), datetime('now')),
        ('cust_paid', 'supabase', 'cust_paid', 'paid@shop.invalid', 'Kiran Paid', 'customer', 'active', datetime('now'), datetime('now'));

      INSERT INTO auth_email_otps (email, otp_hash, salt, purpose, metadata_json, attempts, max_attempts, expires_at, resend_available_at, created_at)
      VALUES
        ('abandoned@shop.invalid', 'hash', 'salt', 'registration', '{"fullName":"Abandoned Shop","phone":"9988776655"}', 0, 5, datetime('now', '+1 hour'), datetime('now'), datetime('now'));
    `);
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  function ctx<P extends Record<string, string> = Record<string, string>>(
    url: string,
    token?: string,
    method = 'GET',
    body?: unknown,
    params: P = {} as P
  ): PagesContext<P> {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    return {
      request: new Request(url, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
      }),
      env,
      params,
      next: async () => new Response(null, { status: 204 }),
    };
  }

  it('enforces strict Platform Owner authorization (401 unauth, 403 non-owner) and customer isolation', async () => {
    expect((await getCrm(ctx('https://preview.pages.dev/api/platform-owner/reseller-crm'))).status).toBe(401);
    expect((await getCrm(ctx('https://preview.pages.dev/api/platform-owner/reseller-crm', 'tok_cust_a'))).status).toBe(403);
    expect((await getCrm(ctx('https://preview.pages.dev/api/platform-owner/reseller-crm', 'tok_super'))).status).toBe(403);

    const mutDenied = await postCrm(
      ctx('https://preview.pages.dev/api/platform-owner/reseller-crm', 'tok_cust_a', 'POST', {
        action: 'update_lead_contact',
        leadKey: 'uid:cust_partial',
        email: 'partial@shop.invalid',
      })
    );
    expect(mutDenied.status).toBe(403);

    // Owner writes private call note; verify customer dashboard never exposes CRM notes
    await postCrm(
      ctx('https://preview.pages.dev/api/platform-owner/reseller-crm', 'tok_owner', 'POST', {
        action: 'add_contact_note',
        leadKey: 'uid:cust_unpaid',
        customerUserId: 'cust_unpaid',
        email: 'unpaid@shop.invalid',
        note: 'Private owner follow-up negotiation note',
      })
    );
    const custDash = await getCustomerDashboard(
      ctx('https://preview.pages.dev/api/customer/dashboard', 'tok_cust_a')
    );
    expect(custDash.status).toBe(200);
    const text = await custDash.text();
    expect(text).not.toContain('Private owner follow-up negotiation note');
    expect(text).not.toContain('partial@shop.invalid');
  });

  it('exposes all registered unpaid + abandoned leads, filters/search/sort, 49 templates, and 9 Owner reports', async () => {
    const res = await getCrm(
      ctx('https://preview.pages.dev/api/platform-owner/reseller-crm', 'tok_owner')
    );
    expect(res.status).toBe(200);
    const data = (await res.json()) as any;
    expect(data.templates.length).toBe(49);
    expect(data.leads.length).toBe(4); // 3 registered + 1 abandoned
    expect(data.reports.totalRegisteredCustomers).toBe(3);
    expect(data.reports.unpaidLeads).toBe(3);
    expect(data.reports.abandonedRegistrations).toBe(1);
    expect(data.reports.verifiedRevenueInr).toBe(0);

    const abandonedRes = await getCrm(
      ctx('https://preview.pages.dev/api/platform-owner/reseller-crm?filter=abandoned&search=Abandoned', 'tok_owner')
    );
    const abandonedBody = (await abandonedRes.json()) as any;
    expect(abandonedBody.leads.length).toBe(1);
    expect(abandonedBody.leads[0].email).toBe('abandoned@shop.invalid');
  });

  it('validates contact phone/WhatsApp, logs notes, prevents accidental overwrite without confirmation, and enforces full E2E deal -> payment -> approval -> delivery', async () => {
    // Reject fake placeholder phone
    const badPhone = await postCrm(
      ctx('https://preview.pages.dev/api/platform-owner/reseller-crm', 'tok_owner', 'POST', {
        action: 'update_lead_contact',
        leadKey: 'uid:cust_unpaid',
        customerUserId: 'cust_unpaid',
        email: 'unpaid@shop.invalid',
        collectedPhone: '0000000000',
        contactStatus: 'contacted',
      })
    );
    expect(badPhone.status).toBe(400);

    // Save genuine contact, consent, due follow-up date & call note
    const okContact = await postCrm(
      ctx('https://preview.pages.dev/api/platform-owner/reseller-crm', 'tok_owner', 'POST', {
        action: 'update_lead_contact',
        leadKey: 'uid:cust_unpaid',
        customerUserId: 'cust_unpaid',
        email: 'unpaid@shop.invalid',
        customerName: 'Raju Unpaid',
        collectedPhone: '9848011223',
        collectedWhatsapp: '919848011223',
        whatsappConsent: true,
        contactStatus: 'interested',
        followUpDate: '2020-01-15',
        channel: 'call',
        outcome: 'Requested Gold Website',
        note: 'Spoke with shop owner in Vijayawada.',
      })
    );
    expect(okContact.status).toBe(200);

    // Create unpublished website + custom ₹5,000 sales deal
    const createDeal = await postCrm(
      ctx('https://preview.pages.dev/api/platform-owner/reseller-crm', 'tok_owner', 'POST', {
        action: 'create_crm_website_deal',
        customerUserId: 'cust_unpaid',
        email: 'unpaid@shop.invalid',
        businessName: 'Raju Electronics Mart',
        templateId: 'electronics-store',
        packageCode: 'business-website',
        packageName: 'Custom Electronics Deal',
        billingCycle: 'yearly',
        sellingPriceInr: 5000,
      })
    );
    expect(createDeal.status).toBe(201);
    const dealBody = (await createDeal.json()) as any;
    expect(dealBody.status).toBe('unpublished');
    expect(dealBody.billingCycle).toBe('yearly');
    const websiteId = dealBody.websiteId as string;

    // Prevent duplicate website & duplicate deal
    const dupDeal = await postCrm(
      ctx('https://preview.pages.dev/api/platform-owner/reseller-crm', 'tok_owner', 'POST', {
        action: 'create_crm_website_deal',
        customerUserId: 'cust_unpaid',
        email: 'unpaid@shop.invalid',
        businessName: 'Raju Electronics Two',
        templateId: 'electronics-store',
      })
    );
    expect(dupDeal.status).toBe(409);

    // Save initial address/SEO + product; then verify overwrite confirmation triggers on conflicting name
    const firstBiz = await postCrm(
      ctx('https://preview.pages.dev/api/platform-owner/reseller-crm', 'tok_owner', 'POST', {
        action: 'collect_update_business_info',
        leadKey: 'uid:cust_unpaid',
        customerUserId: 'cust_unpaid',
        email: 'unpaid@shop.invalid',
        websiteId,
        businessIntake: {
          address: 'MG Road, Vijayawada',
          mapLocation: 'https://maps.google.com/?q=Vijayawada',
          businessHours: '9 AM - 9 PM',
        },
        newProduct: { name: 'Smart TV 43"', priceInr: 24999, category: 'TVs' },
      })
    );
    expect(firstBiz.status).toBe(200);

    const overwriteBlocked = await postCrm(
      ctx('https://preview.pages.dev/api/platform-owner/reseller-crm', 'tok_owner', 'POST', {
        action: 'collect_update_business_info',
        leadKey: 'uid:cust_unpaid',
        customerUserId: 'cust_unpaid',
        email: 'unpaid@shop.invalid',
        websiteId,
        businessIntake: { address: 'Benz Circle, Vijayawada' },
      })
    );
    expect(overwriteBlocked.status).toBe(409);

    const overwriteConfirmed = await postCrm(
      ctx('https://preview.pages.dev/api/platform-owner/reseller-crm', 'tok_owner', 'POST', {
        action: 'collect_update_business_info',
        leadKey: 'uid:cust_unpaid',
        customerUserId: 'cust_unpaid',
        email: 'unpaid@shop.invalid',
        websiteId,
        confirmOverwrite: true,
        businessIntake: { address: 'Benz Circle, Vijayawada' },
      })
    );
    expect(overwriteConfirmed.status).toBe(200);

    // Delivery blocked without approval (409)
    const unapprovedDeliver = await postCrm(
      ctx('https://preview.pages.dev/api/platform-owner/reseller-crm', 'tok_owner', 'POST', {
        action: 'deliver_publish_website',
        leadKey: 'uid:cust_unpaid',
        websiteId,
      })
    );
    expect(unapprovedDeliver.status).toBe(409);

    // Record approval -> still blocked until payment verified (402)
    await postCrm(
      ctx('https://preview.pages.dev/api/platform-owner/reseller-crm', 'tok_owner', 'POST', {
        action: 'record_customer_approval',
        leadKey: 'uid:cust_unpaid',
        websiteId,
        email: 'unpaid@shop.invalid',
        approvalStatus: 'approved',
        approvedByCustomerName: 'Raju',
        approvalNote: 'Looks great on mobile.',
      })
    );

    const unpaidDeliver = await postCrm(
      ctx('https://preview.pages.dev/api/platform-owner/reseller-crm', 'tok_owner', 'POST', {
        action: 'deliver_publish_website',
        leadKey: 'uid:cust_unpaid',
        websiteId,
      })
    );
    expect(unpaidDeliver.status).toBe(402);

    // Record & verify ₹2,000 cash partial advance -> partially_paid, still cannot publish
    const recPart = await postOfflinePayment(
      ctx('https://preview.pages.dev/api/platform-owner/offline-payments', 'tok_owner', 'POST', {
        websiteId,
        ownerId: 'cust_unpaid',
        customerEmail: 'unpaid@shop.invalid',
        planCode: 'business-website',
        planName: 'Custom Electronics Deal',
        expectedAmountInr: 5000,
        amountInr: 2000,
        method: 'cash',
        paymentDate: '2026-12-23',
        referenceNumber: 'CRM-CASH-01',
        paymentKind: 'partial',
      })
    );
    expect(recPart.status).toBe(201);
    const partId = String(((await recPart.json()) as any).payment.id);

    const verPart = await patchOfflinePayment(
      ctx(`https://preview.pages.dev/api/platform-owner/offline-payments/${partId}`, 'tok_owner', 'PATCH', {
        action: 'verify',
      }, { id: partId })
    );
    expect(verPart.status).toBe(200);
    expect(((await verPart.json()) as any).partialAdvanceVerified).toBe(true);

    // Reports check while partially paid: revenue = ₹2,000, partiallyPaidCustomers = 1, followUpsDue = 1
    const midCrm = await (
      await getCrm(ctx('https://preview.pages.dev/api/platform-owner/reseller-crm', 'tok_owner'))
    ).json() as any;
    expect(midCrm.reports.partiallyPaidCustomers).toBe(1);
    expect(midCrm.reports.verifiedRevenueInr).toBe(2000);
    expect(midCrm.reports.followUpsDue).toBe(1);

    // Record & verify final ₹3,000 UPI settlement -> issues invoice, activates entitlement, allows delivery!
    const recFull = await postOfflinePayment(
      ctx('https://preview.pages.dev/api/platform-owner/offline-payments', 'tok_owner', 'POST', {
        websiteId,
        ownerId: 'cust_unpaid',
        customerEmail: 'unpaid@shop.invalid',
        planCode: 'business-website',
        planName: 'Custom Electronics Deal',
        expectedAmountInr: 5000,
        amountInr: 3000,
        method: 'upi',
        paymentDate: '2026-12-23',
        referenceNumber: 'CRM-UPI-02',
        paymentKind: 'full',
      })
    );
    expect(recFull.status).toBe(201);
    const fullId = String(((await recFull.json()) as any).payment.id);

    const verFull = await patchOfflinePayment(
      ctx(`https://preview.pages.dev/api/platform-owner/offline-payments/${fullId}`, 'tok_owner', 'PATCH', {
        action: 'verify',
      }, { id: fullId })
    );
    expect(verFull.status).toBe(200);
    const verFullBody = (await verFull.json()) as any;
    expect(verFullBody.invoiceNumber).toBeTruthy();
    expect(verFullBody.entitlementId).toBeGreaterThan(0);

    // Deliver live now passes cleanly!
    const deliverOk = await postCrm(
      ctx('https://preview.pages.dev/api/platform-owner/reseller-crm', 'tok_owner', 'POST', {
        action: 'deliver_publish_website',
        leadKey: 'uid:cust_unpaid',
        websiteId,
      })
    );
    expect(deliverOk.status).toBe(200);
    const deliverBody = (await deliverOk.json()) as any;
    expect(deliverBody.status).toBe('published');
    expect(deliverBody.deliveryStatus).toBe('delivered');

    // Final Reports verification
    const finalCrm = await (
      await getCrm(ctx('https://preview.pages.dev/api/platform-owner/reseller-crm', 'tok_owner'))
    ).json() as any;
    expect(finalCrm.reports.fullyPaidCustomers).toBe(1);
    expect(finalCrm.reports.websitesDelivered).toBe(1);
    expect(finalCrm.reports.verifiedRevenueInr).toBe(5000);
    const promotedPaidLead = finalCrm.leads.find((l: any) => l.leadKey === 'uid:cust_unpaid');
    expect(promotedPaidLead.deal.billingCycle).toBe('yearly');
    expect(promotedPaidLead.invoices.length).toBe(1);
    expect(finalCrm.auditLogs.some((a: any) => a.action === 'CRM_WEBSITE_DELIVERED')).toBe(true);
  });

  it('wires OwnerResellerCrmPanel and enforces New Shop Customer invite, consent, phone, duplicate and UID-sync security', async () => {
    const crmUi = fs.readFileSync(path.join(root, 'src/components/OwnerResellerCrmPanel.tsx'), 'utf8');
    const studioUi = fs.readFileSync(path.join(root, 'src/components/OwnerResellerStudioPanel.tsx'), 'utf8');
    const dashUi = fs.readFileSync(path.join(root, 'src/components/BusinessOwnerDashboard.tsx'), 'utf8');
    expect(dashUi).toContain("reseller_crm");
    expect(dashUi).toContain("OwnerResellerCrmPanel");
    expect(crmUi).toContain('grid-cols-2 sm:grid-cols-3 lg:grid-cols-5');
    expect(crmUi).toContain('Confirm & Overwrite Customer Content');
    expect(crmUi).toContain('+ New Shop Customer');
    expect(crmUi).not.toContain('newShopCustPassword');
    expect(studioUi).not.toContain('newCustPassword');

    // Non-owner blocked (403)
    expect(
      (
        await postResellerStudio(
          ctx('https://preview.pages.dev/api/platform-owner/reseller-studio', 'tok_cust_a', 'POST', {
            action: 'create_customer_account',
            fullName: 'Bypass',
            email: 'bypass@shop.invalid',
            customerConsent: true,
          })
        )
      ).status
    ).toBe(403);

    // Reject plaintext password submission (400)
    expect(
      (
        await postResellerStudio(
          ctx('https://preview.pages.dev/api/platform-owner/reseller-studio', 'tok_owner', 'POST', {
            action: 'create_customer_account',
            fullName: 'Shop A',
            email: 'pw-bad@shop.invalid',
            password: 'PlainPassword123',
            customerConsent: true,
          })
        )
      ).status
    ).toBe(400);

    // Reject missing explicit customer consent (400)
    expect(
      (
        await postResellerStudio(
          ctx('https://preview.pages.dev/api/platform-owner/reseller-studio', 'tok_owner', 'POST', {
            action: 'create_customer_account',
            fullName: 'No Consent Shop',
            email: 'noconsent@shop.invalid',
            phone: '9848055667',
          })
        )
      ).status
    ).toBe(400);

    // Reject fake/invalid phone numbers (400)
    expect(
      (
        await postResellerStudio(
          ctx('https://preview.pages.dev/api/platform-owner/reseller-studio', 'tok_owner', 'POST', {
            action: 'create_customer_account',
            fullName: 'Fake Phone Shop',
            email: 'fakephone@shop.invalid',
            phone: '9999999999',
            customerConsent: true,
          })
        )
      ).status
    ).toBe(400);

    // Seed prior abandoned-lead follow-up contact, business intake, and call note before promoting
    await postCrm(
      ctx('https://preview.pages.dev/api/platform-owner/reseller-crm', 'tok_owner', 'POST', {
        action: 'update_lead_contact',
        leadKey: 'abandoned:abandoned@shop.invalid',
        email: 'abandoned@shop.invalid',
        contactStatus: 'interested',
        followUpDate: '2026-12-28',
        note: 'Walk-in kirana store prior call note',
      })
    );
    await postCrm(
      ctx('https://preview.pages.dev/api/platform-owner/reseller-crm', 'tok_owner', 'POST', {
        action: 'collect_update_business_info',
        leadKey: 'abandoned:abandoned@shop.invalid',
        email: 'abandoned@shop.invalid',
        businessIntake: { address: 'Main Bazaar, Guntur' },
      })
    );

    // Valid invite onboarding promotes abandoned@shop.invalid cleanly with unverified email + consent + exact UID sync
    const shopCreate = await postResellerStudio(
      ctx('https://preview.pages.dev/api/platform-owner/reseller-studio', 'tok_owner', 'POST', {
        action: 'create_customer_account',
        fullName: 'Walk-in Kirana Owner',
        email: 'abandoned@shop.invalid',
        phone: '9848055667',
        customerConsent: true,
        whatsappConsent: true,
      })
    );
    expect(shopCreate.status).toBe(201);
    const createdText = await shopCreate.text();
    expect(createdText).not.toContain('sb_secret_');
    const createdBody = JSON.parse(createdText) as any;
    expect(createdBody.emailVerified).toBe(false);
    expect(createdBody.inviteEmailSent).toBe(true);
    expect(createdBody.customer.id).toBe('supa_inv_1');

    const addr = db
      .prepare(`SELECT phone FROM customer_addresses WHERE user_id = ? LIMIT 1`)
      .get(createdBody.customer.id) as { phone?: string } | undefined;
    expect(addr?.phone).toBe('9848055667');

    const crmRow = db
      .prepare(`SELECT lead_key, customer_user_id, whatsapp_consent, contact_status, follow_up_date, business_intake_json FROM owner_customer_crm WHERE LOWER(customer_email) = 'abandoned@shop.invalid'`)
      .get() as {
        lead_key: string;
        customer_user_id: string;
        whatsapp_consent: number;
        contact_status: string;
        follow_up_date: string | null;
        business_intake_json: string;
      } | undefined;
    expect(crmRow?.lead_key).toBe('uid:supa_inv_1');
    expect(crmRow?.customer_user_id).toBe('supa_inv_1');
    expect(crmRow?.whatsapp_consent).toBe(1);
    expect(crmRow?.contact_status).toBe('interested');
    expect(crmRow?.follow_up_date).toBe('2026-12-28');
    expect(crmRow?.business_intake_json).toContain('Main Bazaar, Guntur');

    const migratedNotes = db
      .prepare(`SELECT note FROM owner_customer_crm_notes WHERE lead_key = 'uid:supa_inv_1'`)
      .all() as Array<{ note: string }>;
    expect(migratedNotes.some((n) => n.note.includes('Walk-in kirana store prior call note'))).toBe(true);

    // Duplicate account blocked (409)
    expect(
      (
        await postResellerStudio(
          ctx('https://preview.pages.dev/api/platform-owner/reseller-studio', 'tok_owner', 'POST', {
            action: 'create_customer_account',
            fullName: 'Duplicate Kirana',
            email: 'abandoned@shop.invalid',
            phone: '9848055667',
            customerConsent: true,
          })
        )
      ).status
    ).toBe(409);
  });
});
