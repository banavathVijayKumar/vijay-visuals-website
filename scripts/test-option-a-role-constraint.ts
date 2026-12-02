// ============================================================================
// OPTION A — VV_USERS ROLE CHECK CONSTRAINT REGRESSIONS
// D1 vv_users.role CHECK permits only 'customer' and 'admin'.
// Supabase profiles.role is authoritative for privileged roles.
// Static source checks only: no SQL execution, no network, no remote DB,
// no secrets, no Production resource touched.
// ============================================================================

import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const read = (relativePath: string): string =>
  readFileSync(path.resolve(__dirname, '..', relativePath), 'utf8');

let passed = 0;
let failed = 0;

function check(name: string, condition: boolean, evidence = ''): void {
  if (condition) {
    passed++;
    console.log(`  ✓ PASS: ${name}${evidence ? ` — ${evidence}` : ''}`);
  } else {
    failed++;
    console.error(`  ✗ FAIL: ${name}${evidence ? ` — ${evidence}` : ''}`);
  }
}

// 1. Migration 0034 CHECK constraint — only 'customer' and 'admin'
const migration0034 = read('cloudflare/d1/migrations/0034_vv_users_table.sql');
check(
  'Migration 0034 CHECK constraint permits only customer/admin',
  /CHECK\s*\(\s*role\s+IN\s*\(\s*'customer'\s*,\s*'admin'\s*\)\s*\)/i.test(migration0034),
  'CHECK (role IN customer/admin)'
);
check(
  'Migration 0034 does not mention super_admin in role CHECK',
  !/CHECK[\s\S]{0,200}super_admin/i.test(migration0034),
);
check(
  'Migration 0034 does not mention business_owner in role CHECK',
  !/CHECK[\s\S]{0,200}business_owner/i.test(migration0034),
);
check(
  'Migration 0034 does not mention staff/delivery_partner in role CHECK',
  !/CHECK[\s\S]{0,200}(?:staff|delivery_partner)/i.test(migration0034),
);

// 2. _auth.ts:193 — vvRole mapping (super_admin → 'admin', everything else → 'customer')
const authSource = read('functions/api/_auth.ts');
const vvRoleLine = authSource
  .split('\n')
  .find((line) => line.includes("'admin' | 'customer'") || line.includes('vvRole:'));
check(
  '_auth.ts maps vvRole as customer/admin only',
  !!vvRoleLine && /'admin'\s*\|\s*'customer'/.test(vvRoleLine ?? ''),
  `line=${vvRoleLine?.trim() ?? '<not found>'}`
);
check(
  '_auth.ts maps super_admin → admin, else → customer',
  /mappedRole === 'super_admin' \? 'admin' : 'customer'/.test(authSource),
);

// 3. functions/api/admin/users/[id]/role.ts — D1_ROLE_BY_UI_ROLE mapping
const roleEndpointSource = read('functions/api/admin/users/[id]/role.ts');
check(
  'Role endpoint D1_ROLE_BY_UI_ROLE maps super_admin → admin',
  /super_admin:\s*'admin'/.test(roleEndpointSource),
);
check(
  'Role endpoint D1_ROLE_BY_UI_ROLE maps business_owner → customer',
  /business_owner:\s*'customer'/.test(roleEndpointSource),
);
check(
  'Role endpoint D1_ROLE_BY_UI_ROLE maps staff → customer',
  /staff:\s*'customer'/.test(roleEndpointSource),
);
check(
  'Role endpoint D1_ROLE_BY_UI_ROLE maps delivery_partner → customer',
  /delivery_partner:\s*'customer'/.test(roleEndpointSource),
);
check(
  'Role endpoint D1_ROLE_BY_UI_ROLE maps customer → customer',
  /customer:\s*'customer'/.test(roleEndpointSource),
);

// 4. functions/api/admin/overview.ts — role mapping outputs only admin/customer
const overviewSource = read('functions/api/admin/overview.ts');
check(
  'Overview role mapping outputs only admin/customer',
  /role: u\.role === 'admin' \? 'admin' : 'customer'/.test(overviewSource),
);
check(
  'Overview no longer maps to super_admin',
  !/role:\s*[\s\S]{0,200}?\?\s*'super_admin'/.test(overviewSource),
);
check(
  'Overview no longer passes through business_owner/staff/delivery_partner',
  !/(?:business_owner|staff|delivery_partner)/.test(
    overviewSource.split('role:')[1]?.split('\n')[0] ?? ''
  ) || !overviewSource.includes("'business_owner'"),
);

// 5. server.ts — admin role endpoint restricts writes to customer/admin
const serverSource = read('server.ts');
check(
  'server.ts PATCH /api/admin/users/:id/role allows only customer/admin',
  /!\['customer', 'admin'\]\.includes\(role\)/.test(serverSource),
);
check(
  'server.ts PATCH /api/admin/users/:id/role checks admin not super_admin',
  /app\.patch\('\/api\/admin\/users\/:id\/role'[\s\S]{0,300}?if \(req\.dbUser!\.role !== 'admin'\)/.test(
    serverSource,
  ),
);

// 6. server.ts getOrCreateUser repairs super_admin → customer, inserts customer
const usersDbSource = read('src/db/users.ts');
check(
  'getOrCreateUser repairs legacy super_admin → customer',
  /current\.role === 'super_admin' \? 'customer'/.test(usersDbSource),
);
check(
  'getOrCreateUser inserts new users with role customer',
  /role:\s*'customer'/.test(usersDbSource),
);

console.log(`\nOPTION A RESULT: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
