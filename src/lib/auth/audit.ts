import "server-only";
import crypto from "node:crypto";
import { getDb, getTables } from "@/lib/db";
import type { AppDbOrTx } from "@/lib/db/schema";
import type { JsonObject } from "@/lib/db/types";

export interface AuditEntry {
  actorUserId: string | null;
  actorEmail: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  details?: JsonObject | null;
  ipAddress?: string | null;
}

/** Append-only: there is intentionally no update/delete helper for audit logs. */
export async function writeAuditLog(entry: AuditEntry, tx?: AppDbOrTx): Promise<void> {
  const executor = tx ?? (await getDb());
  const t = getTables();
  await executor.insert(t.auditLogs).values({
    id: crypto.randomUUID(),
    actorUserId: entry.actorUserId,
    actorEmail: entry.actorEmail,
    action: entry.action.slice(0, 80),
    entityType: entry.entityType.slice(0, 80),
    entityId: entry.entityId ?? null,
    details: entry.details ?? null,
    ipAddress: entry.ipAddress ? entry.ipAddress.slice(0, 64) : null,
    createdAt: new Date(),
  });
}
