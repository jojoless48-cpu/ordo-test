/* Datenbank-Zugang: Produktion = PostgreSQL (DATABASE_URL), Entwicklung/Tests = PGlite (Postgres im Prozess). */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export interface Db {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  tx<T>(fn: (q: Db) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

/* Zwei gleichzeitige Anfragen wollten denselben eindeutigen Wert; liefert den Namen der verletzten Regel */
export const uniqueViolation = (e: unknown): string | null => { const x = e as { code?: string; constraint?: string }; return x?.code === '23505' ? x.constraint ?? '' : null; };

const schema = readFileSync(fileURLToPath(new URL('./schema.sql', import.meta.url)), 'utf8');

export async function openPglite(dir?: string): Promise<Db> {
  const { PGlite } = await import('@electric-sql/pglite');
  const pg = dir ? new PGlite(dir) : new PGlite();
  await pg.exec(schema);
  const wrap = (c: { query: (s: string, p?: unknown[]) => Promise<{ rows: unknown[] }> }): Db => ({
    query: async <T,>(s: string, p: unknown[] = []) => (await c.query(s, p)).rows as T[],
    tx: (fn) => fn(wrap(c)),
    close: async () => {},
  });
  return {
    ...wrap(pg),
    tx: (fn) => pg.transaction((t) => fn(wrap(t))),
    close: () => pg.close(),
  };
}

export async function openPostgres(url: string): Promise<Db> {
  const { default: pgmod } = await import('pg');
  const pool = new pgmod.Pool({ connectionString: url, max: 10, connectionTimeoutMillis: 10_000, idle_in_transaction_session_timeout: 30_000 });
  pool.on('error', (e) => console.error('Datenbank-Verbindung verloren:', (e as { code?: string }).code ?? e.name)); // sonst beendet eine abgerissene Verbindung den Server
  await pool.query(schema);
  const db: Db = {
    query: async <T,>(s: string, p: unknown[] = []) => (await pool.query(s, p)).rows as T[],
    tx: async (fn) => {
      const c = await pool.connect();
      let broken: Error | undefined;
      try {
        await c.query('BEGIN');
        const inner: Db = { query: async <T,>(s: string, p: unknown[] = []) => (await c.query(s, p)).rows as T[], tx: (f) => f(inner), close: async () => {} };
        const r = await fn(inner);
        await c.query('COMMIT');
        return r;
      } catch (e) {
        await c.query('ROLLBACK').catch((x: Error) => { broken = x; }); // ursprünglichen Fehler behalten, kaputte Verbindung nicht wiederverwenden
        throw e;
      } finally {
        c.release(broken);
      }
    },
    close: () => pool.end(),
  };
  return db;
}
