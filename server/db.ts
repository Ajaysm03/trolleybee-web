/**
 * Database connection (Neon Postgres) shared by the API and Better Auth.
 *
 * DATABASE_URL is added automatically when you connect a Neon database to the
 * Vercel project. Locally it is read from .env.local (see vite.config.ts).
 */
import pg from 'pg';

// Postgres returns NUMERIC as a string to avoid precision loss. Prices and
// quantities in this app are small, so convert them to JS numbers.
pg.types.setTypeParser(pg.types.builtins.NUMERIC, (v) => (v === null ? null : Number(v)));
// Keep DATE columns as plain 'YYYY-MM-DD' strings (no timezone shifting).
pg.types.setTypeParser(pg.types.builtins.DATE, (v) => v);

let _pool: pg.Pool | null = null;

export function getPool(): pg.Pool {
  if (_pool) return _pool;
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL is not set. Add it to .env.local (local) or connect Neon in Vercel.');
  }
  _pool = new pg.Pool({
    connectionString,
    // Serverless functions should keep few connections; Neon's pooled URL does the rest.
    max: 5,
    idleTimeoutMillis: 10_000,
  });
  return _pool;
}

/** Run a query and return all rows. Use $1, $2… placeholders — never build SQL from user input. */
export async function query<T = any>(text: string, params: unknown[] = []): Promise<T[]> {
  const res = await getPool().query(text, params as any[]);
  return res.rows as T[];
}

/** Run a query and return the first row, or null. */
export async function queryOne<T = any>(text: string, params: unknown[] = []): Promise<T | null> {
  const rows = await query<T>(text, params);
  return rows[0] ?? null;
}

/** Run several statements atomically. The callback gets a client with the same query helpers. */
export async function transaction<T>(
  fn: (tx: { query: typeof query; queryOne: typeof queryOne }) => Promise<T>,
): Promise<T> {
  const client = await getPool().connect();
  const txQuery = async (text: string, params: unknown[] = []) =>
    (await client.query(text, params as any[])).rows as any[];
  const txQueryOne = async (text: string, params: unknown[] = []) =>
    (await txQuery(text, params))[0] ?? null;
  try {
    await client.query('BEGIN');
    const result = await fn({ query: txQuery as typeof query, queryOne: txQueryOne as typeof queryOne });
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}
