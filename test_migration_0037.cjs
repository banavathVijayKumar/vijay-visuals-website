const { DatabaseSync } = require('node:sqlite');
const fs = require('node:fs');
const path = require('node:path');

const db = new DatabaseSync(':memory:');
db.exec('PRAGMA foreign_keys = ON;');

// Load base schema
db.exec(fs.readFileSync(path.join('cloudflare/d1/schema.sql'), 'utf8'));

// Load migrations 0001..0036 first, then seed realistic Preview-scale data
const dir = 'cloudflare/d1/migrations';
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
const preFiles = files.filter((f) => !f.startsWith('0037_'));
const migration0037 = files.find((f) => f.startsWith('0037_'));

for (const f of preFiles) {
  db.exec(fs.readFileSync(path.join(dir, f), 'utf8'));
}

// Seed realistic Preview-scale rows (32 cashfree_payments, 8 settlements, 17 cashfree_online store_orders,
// linked seller_payment_transfers child row, and platform_proposals.cashfree_order_id).
db.prepare(
  `INSERT INTO customer_website_publications (website_id, owner_id, public_slug, business_name, website_json, status)
   VALUES ('web_archive_test', 'owner_archive_1', 'archive-shop', 'Archive Test Store', '{}', 'published')`
).run();

for (let i = 1; i <= 32; i++) {
  db.prepare(
    `INSERT INTO cashfree_payments (
      order_id, cf_order_id, payment_session_id, entity_type, reference_id, website_id, user_id,
      user_email, user_phone, base_amount_inr, gst_amount_inr, amount_inr, currency, environment,
      status, cf_payment_id, payment_method, notes_json, raw_response_json, raw_webhook_json
    ) VALUES (?, ?, ?, 'storefront_order', ?, 'web_archive_test', 'buyer_1',
      'buyer@example.com', '9876543210', 100, 0, 100, 'INR', 'sandbox',
      'PAID', ?, 'upi', ?, '{}', '{}')`
  ).run(
    `cf_ord_${i}`,
    `cf_pg_${i}`,
    `sess_${i}`,
    `VV-HIST-${i}`,
    `cf_pay_${i}`,
    JSON.stringify({ idx: i })
  );
}

for (let i = 1; i <= 17; i++) {
  db.prepare(
    `INSERT INTO store_orders (
      order_number, website_id, owner_id, customer_user_id, customer_name, customer_phone,
      customer_email, shipping_address, items_json, subtotal_inr, total_inr, payment_method,
      payment_status, gateway_order_id, gateway_payment_id, order_status, tax_snapshot_json
    ) VALUES (?, 'web_archive_test', 'owner_archive_1', 'buyer_1', ?, '9876543210',
      'buyer@example.com', 'Hyderabad', '[]', 250, 250, 'cashfree_online',
      'paid', ?, ?, 'delivered', '{"registrationStatus":"NOT_REGISTERED"}')`
  ).run(`VV-CF-ORDER-${i}`, `Customer ${i}`, `cf_ord_${i}`, `cf_pay_${i}`);
}

// Child relationship referencing store_orders(id) = 1
db.prepare(
  `INSERT INTO seller_payment_transfers (
    website_id, seller_owner_id, store_order_id, order_number, buyer_user_id,
    seller_linked_account_id, gross_amount_inr, platform_fee_inr, seller_net_amount_inr,
    razorpay_mode, razorpay_order_id, razorpay_payment_id, status
  ) VALUES ('web_archive_test', 'owner_archive_1', 1, 'VV-CF-ORDER-1', 'buyer_1',
    'acc_test_1', 250, 10, 240, 'test', 'order_link_1', 'pay_link_1', 'settled')`
).run();

for (let i = 1; i <= 8; i++) {
  db.prepare(
    `INSERT INTO cashfree_seller_settlements (
      website_id, owner_id, store_order_id, order_number, gross_amount_inr,
      platform_fee_inr, seller_payable_inr, settlement_status, settlement_mode,
      cashfree_split_id, notes_json, idempotency_key
    ) VALUES ('web_archive_test', 'owner_archive_1', ?, ?, 250, 10, 240,
      'pending_activation', 'cashfree_split_pending', ?, '{"audit":true}', ?)`
  ).run(i, `VV-CF-ORDER-${i}`, `split_${i}`, `idem_cf_settle_${i}`);
}

db.prepare(
  `INSERT INTO platform_proposals (
    proposal_number, owner_id, website_id, customer_name, customer_email, business_name,
    package_code, package_name, development_fee_inr, subtotal_inr, gst_percent, gst_inr,
    grand_total_inr, status, cashfree_order_id
  ) VALUES ('PROP-HIST-1', 'owner_archive_1', 'web_archive_test', 'Test Client',
    'client@example.com', 'Client Co', 'starter', 'Starter', 4999, 4999, 0, 0,
    4999, 'paid', 'cf_prop_ord_1')`
).run();

// Now apply Migration 0037 on the populated DB
db.exec(fs.readFileSync(path.join(dir, migration0037), 'utf8'));

let failures = 0;
function check(cond, msg) {
  if (cond) {
    console.log('PASS: ' + msg);
  } else {
    failures++;
    console.error('FAIL: ' + msg);
  }
}

console.log('=== Migration 0037 Populated-DB Preservation & Safety Test ===');
console.log('Migrations applied: ' + preFiles.length + ' + ' + migration0037);

// 1. Active tables/triggers dropped
check(
  !db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='cashfree_payments'").get(),
  'Active table cashfree_payments retired'
);
check(
  !db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='cashfree_seller_settlements'").get(),
  'Active table cashfree_seller_settlements retired'
);
const oldTriggers = db
  .prepare("SELECT name FROM sqlite_master WHERE type='trigger' AND tbl_name LIKE 'cashfree_%'")
  .all();
check(oldTriggers.length === 0, 'Old cashfree triggers dropped');

// 2. Archive tables preserved exact counts & fidelity
const archivedPayments = db.prepare('SELECT COUNT(*) AS cnt FROM legacy_cashfree_payments_archive').get().cnt;
check(archivedPayments === 32, 'All 32 cashfree_payments archived verbatim');
const samplePay = db.prepare('SELECT * FROM legacy_cashfree_payments_archive WHERE id = 32').get();
check(
  samplePay && samplePay.order_id === 'cf_ord_32' && samplePay.cf_payment_id === 'cf_pay_32',
  'Archived cashfree_payments preserved exact IDs and fields'
);

const archivedSettlements = db
  .prepare('SELECT COUNT(*) AS cnt FROM legacy_cashfree_seller_settlements_archive')
  .get().cnt;
check(archivedSettlements === 8, 'All 8 cashfree_seller_settlements archived verbatim');
const sampleSettle = db.prepare('SELECT * FROM legacy_cashfree_seller_settlements_archive WHERE id = 8').get();
check(
  sampleSettle && sampleSettle.cashfree_split_id === 'split_8' && sampleSettle.idempotency_key === 'idem_cf_settle_8',
  'Archived settlements preserved exact IDs, split ID, and idempotency_key'
);

const archivedProp = db
  .prepare('SELECT * FROM legacy_cashfree_proposal_refs_archive WHERE proposal_number = ?')
  .get('PROP-HIST-1');
check(
  archivedProp && archivedProp.cashfree_order_id === 'cf_prop_ord_1',
  'Proposal cashfree_order_id preserved in archive before dropping column'
);
const propCol = db.prepare('PRAGMA table_info(platform_proposals)').all().find((c) => c.name === 'cashfree_order_id');
check(!propCol, 'platform_proposals.cashfree_order_id column removed');

// 3. store_orders and FK children preserved completely intact
const cfOrdersCount = db
  .prepare("SELECT COUNT(*) AS cnt FROM store_orders WHERE payment_method = 'cashfree_online'")
  .get().cnt;
check(cfOrdersCount === 17, "All 17 historical 'cashfree_online' store_orders preserved verbatim");
const order1 = db.prepare('SELECT * FROM store_orders WHERE id = 1').get();
check(
  order1 && order1.order_number === 'VV-CF-ORDER-1' && order1.gateway_order_id === 'cf_ord_1',
  'Historical store_orders ID=1, order_number, and gateway_order_id preserved'
);
const transferCount = db.prepare('SELECT COUNT(*) AS cnt FROM seller_payment_transfers WHERE store_order_id = 1').get().cnt;
check(transferCount === 1, 'Child seller_payment_transfers FK row preserved (not cascade-deleted)');

// 4. Archive immutability & trigger block on new cashfree_online store_orders
let blockedNewOrder = false;
try {
  db.prepare(
    `INSERT INTO store_orders (order_number, website_id, owner_id, customer_name, payment_method)
     VALUES ('VV-NEW-CF-BLOCK', 'web_archive_test', 'owner_archive_1', 'Test', 'cashfree_online')`
  ).run();
} catch (err) {
  blockedNewOrder = String(err.message).includes('Cashfree gateway is decommissioned');
}
check(blockedNewOrder, "Trigger blocks new INSERT into store_orders with payment_method='cashfree_online'");

let blockedArchiveDelete = false;
try {
  db.prepare('DELETE FROM legacy_cashfree_payments_archive WHERE id = 1').run();
} catch {
  blockedArchiveDelete = true;
}
check(blockedArchiveDelete, 'Archive delete protection trigger blocks deletion');

// Normal COD store order insert still works cleanly
db.prepare(
  `INSERT INTO store_orders (order_number, website_id, owner_id, customer_name, payment_method)
   VALUES ('VV-NEW-COD-OK', 'web_archive_test', 'owner_archive_1', 'Test', 'cod')`
).run();
check(
  db.prepare("SELECT COUNT(*) AS cnt FROM store_orders WHERE order_number = 'VV-NEW-COD-OK'").get().cnt === 1,
  'New COD store_orders inserts continue working normally'
);

db.close();
console.log(`\nRESULT: failures=${failures}`);
if (failures > 0) process.exit(1);
