import "server-only";
import crypto from "node:crypto";
import { and, eq, gte, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb, getTables } from "@/lib/db";
import type { AppDbOrTx } from "@/lib/db/schema";

export class InsufficientCreditsError extends Error {
  readonly status = 402 as const;
  readonly code = "INSUFFICIENT_CREDITS" as const;

  constructor(
    message = "Kifayət qədər kreditiniz yoxdur. Kredit əlavə etmək üçün paketlərə keçin.",
  ) {
    super(message);
    this.name = "InsufficientCreditsError";
  }
}

export function creditErrorResponse(err: unknown): NextResponse | null {
  if (err instanceof InsufficientCreditsError) {
    return NextResponse.json(
      { error: err.message, code: err.code },
      { status: err.status },
    );
  }
  return null;
}

export interface CreditMutationResult {
  remainingCredits: number;
  ledgerId: string;
  alreadyProcessed: boolean;
}

export async function consumeCreditWithTx(
  tx: AppDbOrTx,
  params: {
    userId: string;
    cost: number;
    reason: string;
    idempotencyKey: string;
    referenceType?: string | null;
    referenceId?: string | null;
  },
): Promise<CreditMutationResult> {
  const { userId, cost, reason, idempotencyKey, referenceType, referenceId } = params;
  if (!Number.isInteger(cost) || cost < 1) {
    throw new Error("Credit consumption cost must be a positive integer.");
  }

  const t = getTables();

  const existing = await tx
    .select({
      id: t.creditLedger.id,
      userId: t.creditLedger.userId,
      balanceAfter: t.creditLedger.balanceAfter,
    })
    .from(t.creditLedger)
    .where(eq(t.creditLedger.idempotencyKey, idempotencyKey))
    .limit(1);

  if (existing.length > 0) {
    if (existing[0].userId !== userId) {
      throw new Error("Idempotency key belongs to another user.");
    }
    return {
      remainingCredits: existing[0].balanceAfter,
      ledgerId: existing[0].id,
      alreadyProcessed: true,
    };
  }

  const now = new Date();
  const updated = await tx
    .update(t.users)
    .set({
      credits: sql`${t.users.credits} - ${cost}`,
      updatedAt: now,
    })
    .where(
      and(
        eq(t.users.id, userId),
        gte(t.users.credits, cost),
        eq(t.users.isActive, true),
      ),
    )
    .returning({ id: t.users.id, credits: t.users.credits });

  if (updated.length === 0) {
    throw new InsufficientCreditsError();
  }

  const ledgerId = crypto.randomUUID();
  await tx.insert(t.creditLedger).values({
    id: ledgerId,
    userId,
    idempotencyKey,
    delta: -cost,
    balanceAfter: updated[0].credits,
    reason,
    referenceType: referenceType ?? null,
    referenceId: referenceId ?? null,
    createdAt: now,
  });

  return {
    remainingCredits: updated[0].credits,
    ledgerId,
    alreadyProcessed: false,
  };
}

export async function consumeCreditTx(
  userId: string,
  cost: number,
  reason: string,
  idempotencyKey: string,
  ref?: { referenceType?: string | null; referenceId?: string | null },
): Promise<CreditMutationResult> {
  const db = await getDb();
  return db.transaction((tx) =>
    consumeCreditWithTx(tx, {
      userId,
      cost,
      reason,
      idempotencyKey,
      referenceType: ref?.referenceType ?? null,
      referenceId: ref?.referenceId ?? null,
    }),
  );
}

export async function grantCreditWithTx(
  tx: AppDbOrTx,
  params: {
    userId: string;
    amount: number;
    reason: string;
    idempotencyKey: string;
    referenceType?: string | null;
    referenceId?: string | null;
  },
): Promise<CreditMutationResult> {
  const { userId, amount, reason, idempotencyKey, referenceType, referenceId } = params;
  if (!Number.isInteger(amount) || amount < 1) {
    throw new Error("Credit grant amount must be a positive integer.");
  }

  const t = getTables();

  const existing = await tx
    .select({
      id: t.creditLedger.id,
      userId: t.creditLedger.userId,
      balanceAfter: t.creditLedger.balanceAfter,
    })
    .from(t.creditLedger)
    .where(eq(t.creditLedger.idempotencyKey, idempotencyKey))
    .limit(1);

  if (existing.length > 0) {
    if (existing[0].userId !== userId) {
      throw new Error("Idempotency key belongs to another user.");
    }
    return {
      remainingCredits: existing[0].balanceAfter,
      ledgerId: existing[0].id,
      alreadyProcessed: true,
    };
  }

  const now = new Date();
  const updated = await tx
    .update(t.users)
    .set({
      credits: sql`${t.users.credits} + ${amount}`,
      updatedAt: now,
    })
    .where(and(eq(t.users.id, userId), eq(t.users.isActive, true)))
    .returning({ id: t.users.id, credits: t.users.credits });

  if (updated.length === 0) {
    throw new Error("Aktiv istifadəçi tapılmadı");
  }

  const ledgerId = crypto.randomUUID();
  await tx.insert(t.creditLedger).values({
    id: ledgerId,
    userId,
    idempotencyKey,
    delta: amount,
    balanceAfter: updated[0].credits,
    reason,
    referenceType: referenceType ?? null,
    referenceId: referenceId ?? null,
    createdAt: now,
  });

  return {
    remainingCredits: updated[0].credits,
    ledgerId,
    alreadyProcessed: false,
  };
}

export async function refundCreditWithTx(
  tx: AppDbOrTx,
  params: {
    userId: string;
    amount: number;
    reason: string;
    idempotencyKey: string;
    referenceType?: string | null;
    referenceId?: string | null;
  },
): Promise<CreditMutationResult> {
  return grantCreditWithTx(tx, params);
}

export async function refundCreditTx(
  userId: string,
  amount: number,
  reason: string,
  idempotencyKey: string,
  ref?: { referenceType?: string | null; referenceId?: string | null },
): Promise<CreditMutationResult> {
  const db = await getDb();
  return db.transaction((tx) =>
    refundCreditWithTx(tx, {
      userId,
      amount,
      reason,
      idempotencyKey,
      referenceType: ref?.referenceType ?? null,
      referenceId: ref?.referenceId ?? null,
    }),
  );
}
