# Owner Dashboard Payment Environment Fix — Report

- Date: 2026-11-29
- Scope: Preview code only
- Preview host used for context: `https://preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev`
- Production URL untouched: `https://vijay-visuals-site.pages.dev/`

## Status

**PASS**

The Owner Dashboard now separates Sandbox test payments, Live revenue, and Unknown-mode records. Sandbox payments are never counted as Live revenue. Missing or unrecognised environment values are labelled `Unknown`; nothing is defaulted to Live.

## Exact changed files

1. `functions/api/platform-owner/dashboard.ts`
2. `src/components/BusinessOwnerDashboard.tsx`
3. `scripts/test-owner-role-and-dashboard.ts`
4. `reports/owner-dashboard-payment-environment-fix.md` (this report)

No other project files were intentionally modified. Pre-existing unrelated modified/untracked files were preserved.

## Implementation

### API — `functions/api/platform-owner/dashboard.ts`

- Added payment-environment normalisation:
  - `sandbox` / `test` / `testing` → `sandbox`
  - `production` / `live` → `live`
  - missing, empty, null, or unrecognised → `unknown`
- Added top-level `paymentEnvironment` with `configuredMode`, `configuredLabel`, `source: 'CASHFREE_ENV'`, and an explicit policy string.
- Missing `CASHFREE_ENV` now reports `Unknown`; it never falls back to Live.
- Replaced combined Cashfree revenue aggregation with grouped reads:
  - `GROUP BY environment, status`
  - `GROUP BY environment, month`
- Added `environmentTotals` for `sandbox`, `live`, and `unknown`, each with revenue, paid/failed/pending/refunded counts, and refund amount.
- Added `monthlyRevenueByEnvironment` with per-row `environment` and `environmentLabel`.
- Added `environment` and `environmentLabel` to every recent payment record.
- Live-only revenue fields:
  - `overview.liveRevenue`
  - `overview.totalRevenue` (now Live-only, for backward compatibility)
  - `finance.cashfree.totalRevenue`
  - `finance.profitAndLoss.revenue`
  - `finance.monthlyRevenue` (now Live-only)
- Separate non-live fields:
  - `overview.sandboxRevenue`
  - `overview.unknownRevenue`
  - `finance.cashfree.sandboxRevenue`
  - `finance.cashfree.unknownRevenue`
- Existing dashboard sections, role guard, aggregate-only response policy, and `Cache-Control: no-store` remain unchanged.

### UI — `src/components/BusinessOwnerDashboard.tsx`

Business Overview:

- Replaced the ambiguous `Revenue` card with explicit `Live revenue`, `Sandbox (test)`, and `Unknown mode` cards.
- Renamed the chart panel to `Revenue trajectory by payment mode`.
- Shows the configured Cashfree mode (`Live`, `Sandbox`, or `Unknown`) in the panel subtitle.
- Renders separate Live / Sandbox (test) / Unknown series with explicit empty states; no combined chart remains.

Financial Management:

- Added a `Payment environment` panel with `Live revenue`, `Sandbox (test) revenue`, and `Unknown revenue` cards.
- Added an explicit note that Sandbox and Unknown records are never counted as Live revenue or Live net (est.).
- Renamed `Cashfree paid` to `Cashfree paid (all modes)` and `Net profit` to `Live net (est.)` to avoid implying all-mode figures are Live business revenue.
- Added a `Mode` column to the recent-payment table with colour-coded `Live`, `Sandbox (test)`, and `Unknown` badges.
- Kept the existing responsive grid classes and table `overflow-x-auto`; minimum table width was increased from 560px to 680px to fit the additional Mode column.

### Regression coverage — `scripts/test-owner-role-and-dashboard.ts`

Added a test proving:

- Configured mode is `Sandbox` when `CASHFREE_ENV=sandbox`.
- Missing `CASHFREE_ENV` reports `Unknown`.
- Live revenue = 2500, Sandbox revenue = 1500, Unknown revenue = 700 from mixed mock records.
- `overview.totalRevenue` and `finance.cashfree.totalRevenue` equal Live-only revenue.
- Environment totals and monthly revenue are separated by mode.
- Recent payment labels are `Sandbox`, `Live`, `Unknown`, `Unknown` for mixed/invalid mock values.
- Source contains explicit Live-only and Unknown-safe handling.

## Tests and checks

| Command | Result |
|---|---|
| `npx.cmd tsx scripts/test-owner-role-and-dashboard.ts` | PASS — 9/9 checks |
| `npm.cmd run test:preview` | PASS — 9/9 checks |
| `npm.cmd run test:preview-auth-config` | PASS — 17/17 checks |
| `npm.cmd run lint` | PASS — `tsc --noEmit` clean |
| `npm.cmd run build` | PASS — Vite build completed |
| `git diff --check` | PASS — no whitespace errors (only existing CRLF warnings) |

Build emitted only pre-existing warnings about Vite native-config features and large chunk size; neither is related to this change.

## Safety statement

- No Production access or changes.
- No database writes, migrations, or schema changes.
- No payment, refund, pricing, staff, account, role, or security changes.
- No OTP, recovery email, password change, or login attempt was performed.
- No commit, push, or deployment was performed.
- Generated `dist/` build output is ignored by Git and was not committed.
