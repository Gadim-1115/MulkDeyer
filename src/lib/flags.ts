import "server-only";
import { eq } from "drizzle-orm";
import { getDb, getTables } from "@/lib/db";

/** Returns the flag value, or `fallback` when the flag row does not exist. */
export async function isFeatureEnabled(key: string, fallback: boolean): Promise<boolean> {
  const db = await getDb();
  const t = getTables();
  const rows = await db
    .select({ enabled: t.featureFlags.enabled })
    .from(t.featureFlags)
    .where(eq(t.featureFlags.key, key))
    .limit(1);
  return rows[0] ? rows[0].enabled : fallback;
}
