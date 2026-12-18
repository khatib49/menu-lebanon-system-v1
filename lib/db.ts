import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { Pool, type PoolClient } from "pg";

/**
 * The Postgres connection (Supabase in production). Set DATABASE_URL to turn it on; without it the app keeps
 * everything in memory as before, which is what local development and the plain test run use.
 *
 * TLS: hosts other than localhost are reached over TLS. Set DATABASE_CA_CERT to the Supabase certificate (PEM)
 * to also check the server's identity; without it the connection is encrypted but the certificate is not checked.
 */
export const databaseUrl = (): string | undefined => process.env.DATABASE_URL || undefined;

const globalForDb = globalThis as unknown as { __tawlaPool?: Pool };

function sslFor(url: string) {
  const host = new URL(url).hostname;
  if (host === "localhost" || host === "127.0.0.1" || process.env.DATABASE_SSL === "disable") {
    return undefined;
  }
  const ca = process.env.DATABASE_CA_CERT?.replace(/\\n/g, "\n");
  return ca ? { ca, rejectUnauthorized: true } : { rejectUnauthorized: false };
}

export function pool(): Pool {
  const url = databaseUrl();
  if (!url) {
    throw new Error("DATABASE_URL is not set");
  }
  if (!globalForDb.__tawlaPool) {
    // sslmode in the URL would override the ssl option below, so it is dropped here.
    const cleaned = new URL(url);
    cleaned.searchParams.delete("sslmode");
    globalForDb.__tawlaPool = new Pool({ connectionString: cleaned.toString(), ssl: sslFor(url), max: 5, connectionTimeoutMillis: 10_000 });
    globalForDb.__tawlaPool.on("error", (error) => console.error("[tawla] database connection error", error));
  }
  return globalForDb.__tawlaPool;
}

export async function withClient<T>(run: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool().connect();
  try {
    return await run(client);
  } finally {
    client.release();
  }
}

const MIGRATION_LOCK = 7_402_201;

/** Runs the SQL files in db/migrations that have not run yet, in name order, each in its own transaction. */
export async function migrate(): Promise<string[]> {
  const dir = path.join(process.cwd(), "db", "migrations");
  const files = (await readdir(dir)).filter((name) => name.endsWith(".sql")).sort();
  return withClient(async (client) => {
    await client.query("select pg_advisory_lock($1)", [MIGRATION_LOCK]);
    try {
      await client.query("create table if not exists tawla_migrations (name text primary key, applied_at timestamptz not null default now())");
      const done = new Set((await client.query<{ name: string }>("select name from tawla_migrations")).rows.map((row) => row.name));
      const applied: string[] = [];
      for (const name of files.filter((file) => !done.has(file))) {
        const sql = await readFile(path.join(dir, name), "utf8");
        await client.query("begin");
        try {
          await client.query(sql);
          await client.query("insert into tawla_migrations (name) values ($1)", [name]);
          await client.query("commit");
        } catch (error) {
          await client.query("rollback");
          throw error;
        }
        applied.push(name);
      }
      return applied;
    } finally {
      await client.query("select pg_advisory_unlock($1)", [MIGRATION_LOCK]);
    }
  });
}
