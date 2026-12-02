#!/usr/bin/env node
// VIJAY VISUALS — automated consolidated launch-readiness checker.
// Read-only. Uses existing reports as evidence. No production, provider,
// deployment, database, DNS, secret, payment or email action is performed.

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const root = process.cwd();
const reportsDir = path.join(root, 'reports');
const evidenceDir =
  process.env.VVV_EVIDENCE_DIR ||
  path.join(process.env.TEMP || os.tmpdir(), 'opencode', 'fastest-safe-closure', 'logs');

const sources = {
  fast: 'reports/fastest-safe-blocker-closure-report.md',
  remaining: 'reports/remaining-owner-provider-actions.md',
  scorecard: 'reports/vijay-visuals-final-verification-scorecard.md',
  v2: 'reports/final-blocker-remediation-v2.md',
  approvals: 'reports/stage-4-approval-validation-result.md',
  final: 'reports/FINAL-PRODUCTION-LAUNCH-DECISION.md',
  stage5: 'reports/stage-5-integrated-production-readiness.md',
  stage6: 'reports/stage-6-final-production-launch-decision.md',
};

const text = {};
for (const [key, rel] of Object.entries(sources)) {
  const abs = path.join(root, rel);
  text[key] = fs.existsSync(abs) ? fs.readFileSync(abs, 'utf8') : '';
}

const expectedHead = '717f7e93ddee31da9da98f72c4cce5ef6bcaca6c';

function checkEvidence(id, scope, item, needles, sourceKeys) {
  const missing = [];
  const available = [];
  for (const key of sourceKeys) {
    if (!text[key]) missing.push(`${sources[key]} (missing file)`);
    else available.push(sources[key]);
  }
  for (const needle of needles) {
    if (!available.some((rel) => text[Object.keys(sources).find((k) => sources[k] === rel)]?.includes(needle))) {
      missing.push(needle);
    }
  }
  return {
    id,
    scope,
    item,
    status: missing.length === 0 ? 'PASS' : 'FAIL',
    evidence: missing.length === 0 ? available.join('; ') : `missing: ${missing.join(' | ')}`,
  };
}

function section(body, startHeading, endHeading) {
  if (!body.includes(startHeading)) return '';
  const afterStart = body.split(startHeading)[1] || '';
  return endHeading ? (afterStart.split(endHeading)[0] || '') : afterStart;
}

function parseLaunchItems() {
  const body = section(
    text.fast,
    '## 7. All 29 original launch items',
    '## 8. Reconciliation of the 9 NOT EXECUTED action groups',
  );
  const rows = [...body.matchAll(/^\|\s*(RF-\d{2}|G-\d{2}|C-\d{2})\s*\|\s*\*\*(PASS|FAIL|BLOCKED|NOT EXECUTED)\*\*\s*\|\s*(.*?)\s*\|$/gim)];
  return rows.map((m) => ({ id: m[1], scope: 'Original launch item', item: m[3].trim(), status: m[2] }));
}

function parseActionGroups() {
  const body = section(
    text.fast,
    '## 8. Reconciliation of the 9 NOT EXECUTED action groups',
    '## 9. Result',
  );
  const rows = [...body.matchAll(/^\|\s*(\d+)\s*\|\s*(.*?)\s*\|\s*\*\*(NOT EXECUTED)\*\*\s*\|\s*(.*?)\s*\|$/gim)];
  return rows.map((m) => ({
    id: `NE-${m[1].padStart(2, '0')}`,
    scope: 'Gated action group',
    item: m[2].trim(),
    status: m[3],
    evidence: `maps to ${m[4].trim()}`,
  }));
}

const launchItems = parseLaunchItems();
const actionGroups = parseActionGroups();

const integrity = {
  id: 'CH-00',
  scope: 'Checker integrity',
  item: '29 original launch items and 9 action groups parsed from current evidence',
  status:
    launchItems.length === 29 && actionGroups.length === 9 && text.fast.includes(expectedHead)
      ? 'PASS'
      : 'FAIL',
  evidence: `launchItems=${launchItems.length}; actionGroups=${actionGroups.length}; HEAD=${expectedHead}`,
};

const prepItems = [
  integrity,
  checkEvidence('LP-01', 'Local preparation', 'Preservation and integrity', [
    expectedHead,
    '| Protected paths touched in primary | `0/12` |',
    '| Remediation hashes | `36/36` matched',
  ], ['fast']),
  checkEvidence('LP-02', 'Local preparation', 'Production-only 15-file migration set prepared and validated', [
    '### 4.3 Validated Production-only 15-file migration set',
    '403B0DE3E335',
    'E6677992C712',
    'Excluded Preview-only files',
  ], ['fast']),
  checkEvidence('LP-03', 'Local preparation', 'Production/Preview binding separation validated', [
    'migrations_dir = "cloudflare/d1/production"',
    'Preview remains on `cloudflare/d1/migrations`',
  ], ['fast']),
  checkEvidence('LP-04', 'Local preparation', 'Isolated local D1 migration suite', [
    '`60 PASS / 0 FAIL`',
  ], ['fast']),
  checkEvidence('LP-05', 'Local preparation', 'Consolidated local test evidence reused', [
    '43/43 commands exited `0`',
    '1810 PASS assertions/lines',
    '0 FAIL',
  ], ['fast']),
  checkEvidence('LP-06', 'Local preparation', 'Templates, pricing, GST, refund dependency and white-label validation', [
    '36/36',
    '₹73,964',
    'refundPolicyApproved=false',
    'White-label behavior',
  ], ['fast']),
  checkEvidence('LP-07', 'Local preparation', 'Security, auth, payment and tenant-isolation local suites', [
    '`test:supabase-role-lockdown` | `47 passed, 0 failed`',
    '`test:cashfree-security` | `36 PASSED, 0 FAILED`',
    '`test:business-owner-dashboard` | `109 PASSED, 0 FAILED`',
  ], ['fast']),
  checkEvidence('LP-08', 'Local preparation', 'Supabase, Cashfree and Cloudflare evidence checklists', [
    '## 5. Supabase evidence checklist',
    '## 6. Cashfree evidence checklist',
    '## 7. Cloudflare evidence checklist',
  ], ['remaining']),
  checkEvidence('LP-09', 'Local preparation', 'Production configuration, webhook, DNS/TLS, policy, security and backup checklists', [
    '## 7A. Production configuration checklist',
    '## 7B. Webhook configuration and verification checklist',
    '## 7C. DNS, custom domain and SSL checklist',
    '## 7D. GST, pricing, refund and cancellation policies',
    '## 7E. Security, accessibility, performance, monitoring and backup procedures',
  ], ['remaining']),
  checkEvidence('LP-10', 'Local preparation', 'Approval validation is truthful and unsigned', [
    '**0/26 signed**',
    '`0/9`',
    '`0/17`',
  ], ['remaining', 'approvals', 'fast']),
  {
    id: 'LP-11',
    scope: 'Local preparation',
    item: 'Automated consolidated launch-readiness checker exists',
    status: fs.existsSync(path.join(root, 'scripts', 'check-launch-readiness.mjs')) ? 'PASS' : 'FAIL',
    evidence: 'scripts/check-launch-readiness.mjs',
  },
];

function countStatus(items, status) {
  return items.filter((i) => i.status === status).length;
}

const launchCounts = {
  PASS: countStatus(launchItems, 'PASS'),
  FAIL: countStatus(launchItems, 'FAIL'),
  BLOCKED: countStatus(launchItems, 'BLOCKED'),
  NOT_EXECUTED: countStatus(launchItems, 'NOT EXECUTED'),
};
const prepCounts = {
  PASS: countStatus(prepItems, 'PASS'),
  FAIL: countStatus(prepItems, 'FAIL'),
};

const localReady = prepCounts.FAIL === 0;
const overall = localReady ? 'PRE-LAUNCH READY (LOCAL PREPARATION)' : 'PRE-LAUNCH NOT READY (LOCAL EVIDENCE INCOMPLETE)';

const lines = [];
lines.push('# VIJAY VISUALS — automated pre-launch readiness check');
lines.push('');
lines.push(`- **Generated by:** \`scripts/check-launch-readiness.mjs\``);
lines.push(`- **Mode:** read-only evidence validation. No external action performed.`);
lines.push(`- **Evidence directory:** \`${evidenceDir}\` (present: ${fs.existsSync(evidenceDir) ? 'yes' : 'no'})`);
lines.push('');
lines.push('## Summary');
lines.push('');
lines.push('| Scope | PASS | FAIL | BLOCKED | NOT EXECUTED |');
lines.push('|---|---:|---:|---:|---:|');
lines.push(`| Local preparation | ${prepCounts.PASS} | ${prepCounts.FAIL} | 0 | 0 |`);
lines.push(`| Original 29 launch items | ${launchCounts.PASS} | ${launchCounts.FAIL} | ${launchCounts.BLOCKED} | ${launchCounts.NOT_EXECUTED} |`);
lines.push(`| Gated action groups | 0 | 0 | 0 | ${actionGroups.length} |`);
lines.push('');
lines.push(`**Local preparation:** ${localReady ? 'READY' : 'NOT READY'}`);
lines.push(`**Production launch:** NOT READY`);
lines.push(`**Overall:** ${overall}`);
lines.push('');
lines.push('## Local preparation items');
lines.push('');
lines.push('| ID | Item | Status | Evidence |');
lines.push('|---|---|---|---|');
for (const i of prepItems) lines.push(`| ${i.id} | ${i.item} | **${i.status}** | ${i.evidence} |`);
lines.push('');
lines.push('## Original 29 launch items');
lines.push('');
lines.push('| ID | Item | Status | Evidence |');
lines.push('|---|---|---|---|');
for (const i of launchItems) lines.push(`| ${i.id} | ${i.item} | **${i.status}** | Carried in \`reports/fastest-safe-blocker-closure-report.md\` §7 |`);
lines.push('');
lines.push('## Gated action groups — NOT EXECUTED');
lines.push('');
lines.push('| ID | Item | Status | Maps to |');
lines.push('|---|---|---|---|');
for (const i of actionGroups) lines.push(`| ${i.id} | ${i.item} | **${i.status}** | ${i.evidence} |`);
lines.push('');
lines.push('## Gate policy');
lines.push('');
lines.push('- Local preparation PASS is not Production launch PASS.');
lines.push('- Unsigned approvals, missing credentials, unactivated providers, unexecuted live tests and absent deployment evidence are never marked PASS.');
lines.push('- External approval and provider gates remain FAIL, BLOCKED or NOT EXECUTED until real evidence exists.');
lines.push('');

const markdown = lines.join('\n');
if (process.argv.includes('--json')) {
  console.log(JSON.stringify({
    overall,
    localReady,
    productionLaunchReady: false,
    prepCounts,
    launchCounts,
    actionGroups: actionGroups.length,
    prepItems,
    launchItems,
    actionGroupItems: actionGroups,
  }, null, 2));
} else {
  console.log(markdown);
}
process.exit(localReady ? 0 : 1);
