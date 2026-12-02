import "server-only";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import { drizzle as drizzleSqliteProxy } from "drizzle-orm/sqlite-proxy";
import { Pool } from "pg";
import { getEnv, isPostgresDatabaseUrl } from "@/lib/env";
import { bootstrapPostgres, bootstrapSqlite } from "./bootstrap";
import { getSchemaTables, pgSchema, sqliteSchema, type AppDb, type AppSchema } from "./schema";

export type DbDriver = "sqlite" | "postgres";

interface DbGlobalState {
  driver?: DbDriver;
  db?: AppDb;
  sqlite?: DatabaseSync;
  pool?: Pool;
  bootstrapPromise?: Promise<void>;
  txChain: Promise<unknown>;
  activeUrl?: string;
}

const globalForDb = globalThis as unknown as { __mulkdeyerDbState?: DbGlobalState };

function getState(): DbGlobalState {
  if (!globalForDb.__mulkdeyerDbState) {
    globalForDb.__mulkdeyerDbState = {
      txChain: Promise.resolve(),
    };
  }
  return globalForDb.__mulkdeyerDbState;
}

function resolveSqlitePath(databaseUrl: string): string {
  if (databaseUrl === ":memory:" || databaseUrl === "file::memory:") {
    return ":memory:";
  }
  const stripped = databaseUrl.startsWith("file:") ? databaseUrl.slice(5) : databaseUrl;
  return path.isAbsolute(stripped)
    ? stripped
    : path.resolve(/*turbopackIgnore: true*/ process.cwd(), stripped);
}

function normalizeSqliteParam(value: unknown): SQLInputValue {
  if (value === undefined || value === null) return null;
  if (typeof value === "boolean") return value ? 1 : 0;
  if (value instanceof Date) return value.getTime();
  if (typeof value === "number" || typeof value === "string" || typeof value === "bigint") {
    return value;
  }
  if (value instanceof Uint8Array) return value;
  return JSON.stringify(value);
}

function withSqliteTxLock(dbInstance: AppDb, state: DbGlobalState): AppDb {
  return new Proxy(dbInstance, {
    get(target, prop, receiver) {
      if (prop === "transaction") {
        return async function lockedTransaction<T>(
          callback: Parameters<AppDb["transaction"]>[0],
          config?: Parameters<AppDb["transaction"]>[1],
        ): Promise<T> {
          const runTx = () =>
            (target.transaction as unknown as (
              cb: typeof callback,
              cfg?: typeof config,
            ) => Promise<T>)(callback, config);

          const next = state.txChain.then(runTx, runTx);
          state.txChain = next.then(
            () => undefined,
            () => undefined,
          );
          return next;
        };
      }
      return Reflect.get(target, prop, receiver);
    },
  });
}

function initializeConnection(): DbGlobalState {
  const state = getState();
  const env = getEnv();
  const databaseUrl = env.DATABASE_URL;

  if (state.db && state.activeUrl === databaseUrl) {
    return state;
  }

  state.activeUrl = databaseUrl;

  if (isPostgresDatabaseUrl(databaseUrl)) {
    const pool = new Pool({
      connectionString: databaseUrl,
      max: 10,
      idleTimeoutMillis: 30_000,
    });
    const pgDb = drizzlePg(pool, { schema: pgSchema });
    state.driver = "postgres";
    state.pool = pool;
    state.db = pgDb;
    state.bootstrapPromise = undefined;
    return state;
  }

  const sqlitePath = resolveSqlitePath(databaseUrl);
  if (sqlitePath !== ":memory:") {
    fs.mkdirSync(path.dirname(sqlitePath), { recursive: true });
  }

  const sqlite = new DatabaseSync(sqlitePath);
  if (sqlitePath !== ":memory:") {
    sqlite.exec("PRAGMA journal_mode = WAL;");
  }
  sqlite.exec("PRAGMA busy_timeout = 5000;");
  sqlite.exec("PRAGMA foreign_keys = ON;");

  const sqliteProxyDb = drizzleSqliteProxy(
    async (sql, params, method) => {
      const stmt = sqlite.prepare(sql);
      stmt.setReturnArrays(true);
      const bound = (params ?? []).map(normalizeSqliteParam);

      if (method === "run") {
        stmt.run(...bound);
        return { rows: [] };
      }

      if (method === "get") {
        const row = stmt.get(...bound) as unknown[] | undefined;
        return { rows: row as unknown as unknown[][] };
      }

      const rows = stmt.all(...bound) as unknown as unknown[][];
      return { rows };
    },
    { schema: sqliteSchema },
  );

  const unifiedDb = withSqliteTxLock(sqliteProxyDb as unknown as AppDb, state);
  state.driver = "sqlite";
  state.sqlite = sqlite;
  state.db = unifiedDb;
  state.bootstrapPromise = undefined;
  return state;
}

export async function ensureBootstrapped(): Promise<void> {
  const state = initializeConnection();
  if (!state.bootstrapPromise) {
    state.bootstrapPromise = (async () => {
      if (state.driver === "postgres" && state.pool) {
        await bootstrapPostgres(state.pool);
      } else if (state.driver === "sqlite" && state.sqlite) {
        bootstrapSqlite(state.sqlite);
      }
    })().catch((err) => {
      state.bootstrapPromise = undefined;
      throw err;
    });
  }
  await state.bootstrapPromise;
}

export async function getDb(): Promise<AppDb> {
  await ensureBootstrapped();
  const state = getState();
  if (!state.db) {
    throw new Error("Database failed to initialize.");
  }
  return state.db;
}

export function getDbDriver(): DbDriver {
  const state = initializeConnection();
  return state.driver ?? (isPostgresDatabaseUrl() ? "postgres" : "sqlite");
}

export async function pingDb(): Promise<boolean> {
  try {
    await ensureBootstrapped();
    const state = getState();
    if (state.driver === "postgres" && state.pool) {
      const res = await state.pool.query("SELECT 1 AS ok");
      return Boolean(res.rows[0]?.ok === 1);
    }
    if (state.driver === "sqlite" && state.sqlite) {
      const row = state.sqlite.prepare("SELECT 1 AS ok").get() as { ok?: number } | undefined;
      return row?.ok === 1;
    }
    return false;
  } catch {
    return false;
  }
}

export function getTables(): AppSchema {
  return getSchemaTables();
}

export async function resetDbConnectionForTests(): Promise<void> {
  if (process.env.NODE_ENV !== "test") {
    throw new Error("resetDbConnectionForTests() is strictly restricted to NODE_ENV=test");
  }
  const state = getState();
  if (state.sqlite) {
    try {
      state.sqlite.close();
    } catch {
      // ignore close errors during test teardown
    }
  }
  if (state.pool) {
    try {
      await state.pool.end();
    } catch {
      // ignore pool close errors during test teardown
    }
  }
  globalForDb.__mulkdeyerDbState = {
    txChain: Promise.resolve(),
  };
}
