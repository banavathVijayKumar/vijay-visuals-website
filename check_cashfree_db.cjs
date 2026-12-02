const { DatabaseSync } = require('node:sqlite');
const fs = require('fs');
const path = require('path');

const db = new DatabaseSync(':memory:');
db.exec('PRAGMA foreign_keys = ON;');

// Load schema
db.exec(fs.readFileSync(path.join('cloudflare/d1/schema.sql'), 'utf8'));

// Load all migrations in order
const dir = 'cloudflare/d1/migrations';
const files = fs.readdirSync(dir).filter(f => f.endsWith('.sql')).sort();
for (const f of files) {
  try {
    db.exec(fs.readFileSync(path.join(dir, f), 'utf8'));
  } catch(e) {
    console.log('MIGRATION ERROR ' + f + ': ' + e.message);
  }
}

console.log('=== DATABASE INSPECTION: In-memory SQLite built from schema + all 36 migrations ===');
console.log('Database inspected: LOCAL IN-MEMORY (built from cloudflare/d1/schema.sql + cloudflare/d1/migrations/)');
console.log('NOT Production, NOT remote Preview D1.\n');

// Check Cashfree table row counts
console.log('--- Cashfree-specific table row counts ---');
const tables = ['cashfree_payments', 'cashfree_seller_settlements'];
for (const t of tables) {
  try {
    const row = db.prepare('SELECT COUNT(*) AS cnt FROM ' + t).get();
    console.log(t + ': ' + row.cnt + ' rows');
  } catch(e) {
    console.log(t + ': TABLE NOT FOUND (' + e.message + ')');
  }
}

// Check cf_ prefixed IDs in shared tables
console.log('\n--- cf_ prefixed IDs in shared payment/order tables ---');
try {
  const row = db.prepare("SELECT COUNT(*) AS cnt FROM platform_payments WHERE razorpay_order_id LIKE 'cf_%'").get();
  console.log('platform_payments with cf_ razorpay_order_id: ' + row.cnt);
} catch(e) { console.log('platform_payments: ' + e.message); }

try {
  const row = db.prepare("SELECT COUNT(*) AS cnt FROM store_orders WHERE gateway_order_id LIKE 'cf_%'").get();
  console.log('store_orders with cf_ gateway_order_id: ' + row.cnt);
} catch(e) { console.log('store_orders: ' + e.message); }

// Check store_orders payment_method values
console.log('\n--- store_orders payment_method distribution ---');
try {
  const rows = db.prepare('SELECT payment_method, COUNT(*) AS cnt FROM store_orders GROUP BY payment_method').all();
  console.log(JSON.stringify(rows, null, 2));
} catch(e) { console.log('store_orders: ' + e.message); }

// Check platform_payments payment_gateway values
console.log('\n--- platform_payments payment_gateway distribution ---');
try {
  const rows = db.prepare('SELECT payment_gateway, COUNT(*) AS cnt FROM platform_payments GROUP BY payment_gateway').all();
  console.log(JSON.stringify(rows, null, 2));
} catch(e) { console.log('platform_payments: ' + e.message); }

// Check all tables
console.log('\n--- All tables (alphabetical) ---');
const allTables = db.prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name").all();
console.log(allTables.map(t => t.name).join('\n'));

// Check foreign keys on Cashfree tables
console.log('\n--- Foreign keys on Cashfree tables ---');
for (const t of tables) {
  try {
    const fks = db.prepare('PRAGMA foreign_key_list(' + t + ')').all();
    console.log(t + ': ' + JSON.stringify(fks));
  } catch(e) { console.log(t + ': ' + e.message); }
}

// Check indexes on Cashfree tables
console.log('\n--- Indexes on Cashfree tables ---');
for (const t of tables) {
  try {
    const idxs = db.prepare("SELECT name FROM sqlite_master WHERE type='index' AND tbl_name='" + t + "'").all();
    console.log(t + ': ' + idxs.map(i => i.name).join(', '));
  } catch(e) { console.log(t + ': ' + e.message); }
}

// Check triggers
console.log('\n--- All triggers ---');
const triggers = db.prepare("SELECT name, tbl_name FROM sqlite_master WHERE type='trigger' ORDER BY name").all();
console.log(JSON.stringify(triggers, null, 2));

// Check migration 0032 seller_owned_gateways provider constraint
console.log('\n--- seller_owned_gateways table schema ---');
try {
  const schema = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='seller_owned_gateways'").get();
  console.log(schema.sql);
} catch(e) { console.log('seller_owned_gateways: ' + e.message); }

db.close();
