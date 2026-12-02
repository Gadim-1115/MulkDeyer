import "server-only";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { isPostgresDatabaseUrl } from "@/lib/env";
import * as pgSchema from "./schema.pg";
import * as sqliteSchema from "./schema.sqlite";

export type AppDb = NodePgDatabase<typeof pgSchema>;
export type AppTx = Parameters<Parameters<AppDb["transaction"]>[0]>[0];
export type AppDbOrTx = AppDb | AppTx;
export type AppSchema = typeof pgSchema;

export function getSchemaTables(): AppSchema {
  return (isPostgresDatabaseUrl() ? pgSchema : sqliteSchema) as unknown as AppSchema;
}

export { pgSchema, sqliteSchema };
