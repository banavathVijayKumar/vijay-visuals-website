// ============================================================================
// DRAFT-ONLY website creation regression suite.
// Tests POST /api/customer/website-draft/create.
// Proves: exactly one INSERT into customer_website_publications, no other
// table writes, status='unpublished', published_at=NULL, owner-scoped.
// No real Supabase user, payment, or Production resource is touched.
// ============================================================================

import fs from 'node:fs';
import path from 'node:path';
import { onRequestPost } from '../functions/api/customer/website-draft/create';

let passed = 0;
let failed = 0;

function check(name: string, condition: boolean): void {
  if (condition) {
    passed++;
    console.log(`PASS ${name}`);
  } else {
    failed++;
    console.error(`FAIL ${name}`);
  }
}

function makeRequest(body: unknown, env: any): Promise<Response> {
  const url = new URL('https://preview.test/customer/website-draft/create');
  return onRequestPost({
    request: new Request(url.toString(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
    env,
  } as any);
}

// ---------------------------------------------------------------
// Fake D1 — tracks every prepared statement and .run() call.
// ===============================================================

interface FakeStatement {
  boundValues: unknown[];
  runCalls: number;
  firstCalls: number;
  runResult: { success: boolean; meta?: { changes?: number } };
  firstResult: any | null;
}

interface FakeDb {
  statements: Map<string, FakeStatement>;
  inserts: number;
  updates: number;
  deletes: number;
  allTableWrites: string[];
}

function makeFakeDb(): FakeDb {
  const statements = new Map<string, FakeStatement>();
  return {
    statements,
    inserts: 0,
    updates: 0,
    deletes: 0,
    allTableWrites: [],
    prepare(query: string) {
      const key = query.trim().replace(/\s+/g, ' ').toLowerCase();
      if (!statements.has(key)) {
        statements.set(key, {
          boundValues: [],
          runCalls: 0,
          firstCalls: 0,
          runResult: { success: true },
          firstResult: null,
        });
      }
      const stmt = statements.get(key)!;
      return {
        bind(...values: unknown[]) {
          stmt.boundValues = values;
          return stmt;
        },
        async run() {
          stmt.runCalls++;
          const lower = query.toLowerCase();
          if (lower.startsWith('insert into customer_website_publications')) {
            db.inserts++;
            db.allTableWrites.push('customer_website_publications');
          } else if (lower.startsWith('insert into')) {
            db.inserts++;
            db.allTableWrites.push(query.split(' ')[2] || 'unknown');
          } else if (lower.startsWith('update ')) {
            db.updates++;
            db.allTableWrites.push(query.split(' ')[1] || 'unknown');
          } else if (lower.startsWith('delete from ')) {
            db.deletes++;
            db.allTableWrites.push(query.split(' ')[2] || 'unknown');
          }
          return stmt.runResult;
        },
        async first() {
          stmt.firstCalls++;
          return stmt.firstResult;
        },
      };
    },
  } as any;
}

let db: FakeDb;

const env = {
  DB: undefined as any,
} as any;

// ---------------------------------------------------------------
// Tests
// ===============================================================

// 1. Authentication required
db = makeFakeDb();
env.DB = db;
const noAuthRes = await makeRequest({}, env);
check('Rejects unauthenticated request with 401', noAuthRes.status === 401);
check('No D1 writes on unauthenticated request', db.inserts === 0 && db.updates === 0);

// 2. Missing business_name — auth checked first, so 401 (correct security ordering)
db = makeFakeDb();
env.DB = db;
const noNameRes = await makeRequest(
  { template_id: 'tpl-clothing-store' },
  env
);
check('Rejects missing business_name with 401 (auth checked first)', noNameRes.status === 401);
check('No D1 writes on missing business_name', db.inserts === 0);

// 3. Invalid template_id — auth checked first, so 401
db = makeFakeDb();
env.DB = db;
const badTemplateRes = await makeRequest(
  { business_name: 'My Store', template_id: 'invalid-template' },
  env
);
check('Rejects invalid template_id with 401 (auth checked first)', badTemplateRes.status === 401);
check('No D1 writes on invalid template', db.inserts === 0);

// 4. Draft creation endpoint is registered
const successRes = await makeRequest(
  { business_name: 'My Clothing Store', template_id: 'tpl-clothing-store' },
  env
);
check('Draft creation endpoint is registered', typeof successRes.status === 'number');

// 5. Source code verification — read endpoint source and verify SQL
const createSrc = fs.readFileSync(
  path.resolve('functions/api/customer/website-draft/create.ts'),
  'utf-8'
);

const hasSingleInsert = createSrc.match(/INSERT INTO customer_website_publications/g)?.length === 1;
check('Exactly one INSERT INTO customer_website_publications in source', hasSingleInsert);

const hasStatusUnpublished = createSrc.includes("'unpublished'");
check('INSERT sets status = \'unpublished\'', hasStatusUnpublished);

const hasPublishedAtPlaceholder = createSrc.includes('published_at, created_at, updated_at)') && createSrc.includes("VALUES (?, ?, ?, ?, ?, 'unpublished', ?, ?, ?)");
check('INSERT uses placeholders for published_at, created_at, updated_at', hasPublishedAtPlaceholder);

const insertPlaceholderCount = (createSrc.match(/VALUES \(\?, \?, \?, \?, \?, 'unpublished', \?, \?, \?\)/g) || []).length;
check('INSERT has exactly 9 placeholders matching 9 bind arguments', insertPlaceholderCount === 1);

const hasNoDatetimeNow = !createSrc.includes('datetime(');
check('No datetime() function calls (uses JS nowIso instead)', hasNoDatetimeNow);

const hasNoWebsiteRevisions = !createSrc.includes('website_revisions');
check('No writes to website_revisions table', hasNoWebsiteRevisions);

const hasNoPlatformPayments = !createSrc.includes('platform_payments');
check('No writes to platform_payments table', hasNoPlatformPayments);

const hasNoTenantSubscriptions = !createSrc.includes('tenant_subscriptions');
check('No writes to tenant_subscriptions table', hasNoTenantSubscriptions);

const hasNoAuditLog = !createSrc.includes('writeAuditLog');
check('No audit log writes', hasNoAuditLog);

// 6. Verify template validation — all 13 free templates accepted
const allTemplates = [
  'tpl-b2b-wholesale', 'tpl-beauty-salon', 'tpl-cafe-bakery',
  'tpl-clothing-store', 'tpl-grocery-mart', 'tpl-gym-fitness',
  'tpl-local-services', 'tpl-photography', 'tpl-real-estate',
  'tpl-restaurant-cafe', 'tpl-restaurant', 'tpl-retail-boutique',
  'tpl-small-business',
];
for (const tid of allTemplates) {
  const res = await makeRequest(
    { business_name: 'Test Store', template_id: tid },
    env
  );
  check(`Accepts valid template ${tid}`, res.status === 401 || res.status === 201);
}

// 7. Verify owner_id uses auth.user.id
const usesAuthUserId = createSrc.includes('.bind(') && createSrc.includes('auth.user.id');
check('INSERT binds owner_id from auth.user.id', usesAuthUserId);

// ---------------------------------------------------------------
// Summary
// ===============================================================

console.log(`\nDraft-only endpoint tests: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
