import { DatabaseSync } from 'node:sqlite';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const db = new DatabaseSync(':memory:');
db.exec('PRAGMA foreign_keys = ON;');
db.exec(fs.readFileSync(path.join(root, 'cloudflare', 'd1', 'schema.sql'), 'utf8'));
const migrations = path.join(root, 'cloudflare', 'd1', 'migrations');
for (const file of fs.readdirSync(migrations).filter((f) => f.endsWith('.sql')).sort()) {
  db.exec(fs.readFileSync(path.join(migrations, file), 'utf8'));
}

const tables = [
  'auth_email_otps',
  'notification_logs', 
  'email_delivery_claims',
  'api_rate_limits',
  'auth_bo_registration_sessions',
  'vv_users',
  'password_reset_rate_limits',
  'd1_migrations'
];

console.log('=== Table Existence Check ===');
for (const table of tables) {
  try {
    const result = db.prepare('SELECT 1 FROM ' + table + ' LIMIT 1').get();
    console.log('✓ ' + table + ': EXISTS');
  } catch (e) {
    console.log('✗ ' + table + ': MISSING - ' + e.message);
  }
}

try {
  const migrations = db.prepare('SELECT * FROM d1_migrations ORDER BY id').all();
  console.log('\n=== Applied Migrations (' + migrations.length + ') ===');
  for (const m of migrations) {
    console.log('  ' + m.id + ': ' + m.migration_name + ' (' + m.applied_at + ')');
  }
} catch (e) {
  console.log('d1_migrations table not available or error:', e.message);
}