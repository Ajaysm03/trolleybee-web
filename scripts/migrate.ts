/**
 * Creates/updates all database tables.
 *
 *   npm run db:migrate
 *
 * Reads DATABASE_URL from .env.local (or from the environment). Safe to run
 * again after updates: it only adds what is missing.
 */
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
for (const file of ['.env.local', '.env']) {
  const p = path.join(root, file);
  if (existsSync(p)) process.loadEnvFile(p);
}

const { getMigrations } = await import('better-auth/db/migration');
const { auth } = await import('../server/auth.js');
const { getPool } = await import('../server/db.js');

console.log('1/2  Better Auth tables (user, session, account, verification)…');
const { toBeCreated, toBeAdded, runMigrations } = await getMigrations(auth.options);
if (toBeCreated.length || toBeAdded.length) {
  await runMigrations();
  console.log(`     created ${toBeCreated.length} table(s), updated ${toBeAdded.length}`);
} else {
  console.log('     already up to date');
}

console.log('2/2  TrolleyBee tables…');
await getPool().query(readFileSync(path.join(root, 'server/schema.sql'), 'utf8'));
console.log('     done');

await getPool().end();
console.log('✅ Database is ready.');
