import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  InsufficientCreditsError,
  consumeCreditTx,
  consumeCreditWithTx,
  grantCreditWithTx,
  refundCreditTx,
} from "@/lib/billing/credits";
import { getDb, getTables } from "@/lib/db";
import { createIsolatedTestEnv, type IsolatedTestContext } from "../helpers/test-db";

let ctx: IsolatedTestContext;

beforeAll(async () => {
  ctx = await createIsolatedTestEnv();
});

afterAll(async () => {
  await ctx.cleanup();
});

async function createUserWithCredits(credits: number): Promise<string> {
  const db = await getDb();
  const t = getTables();
  const id = crypto.randomUUID();
  const now = new Date();

  await db.insert(t.users).values({
    id,
    email: `credit-${id}@mulkdeyer.az`,
    passwordHash: "hash",
    fullName: "Credit Tester",
    role: "USER",
    planTier: "FREE",
    credits,
    isActive: true,
    createdAt: now,
    updatedAt: now,
  });

  return id;
}

describe("Atomic credit ledger & transaction safety (Check #7)", () => {
  it("prevents double-spend under concurrent Promise.all credit deductions", async () => {
    const userId = await createUserWithCredits(1);

    const attempts = await Promise.allSettled(
      [1, 2, 3, 4, 5].map((i) =>
        consumeCreditTx(userId, 1, "manual_valuation", `race:${userId}:${i}`),
      ),
    );

    const fulfilled = attempts.filter((a) => a.status === "fulfilled");
    const rejected = attempts.filter(
      (a): a is PromiseRejectedResult => a.status === "rejected",
    );

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(4);
    for (const r of rejected) {
      expect(r.reason).toBeInstanceOf(InsufficientCreditsError);
      expect((r.reason as InsufficientCreditsError).status).toBe(402);
    }

    const db = await getDb();
    const t = getTables();
    const userRows = await db
      .select({ credits: t.users.credits })
      .from(t.users)
      .where(eq(t.users.id, userId));
    expect(userRows[0]?.credits).toBe(0);

    const ledgerRows = await db
      .select()
      .from(t.creditLedger)
      .where(eq(t.creditLedger.userId, userId));
    expect(ledgerRows).toHaveLength(1);
    expect(ledgerRows[0]?.delta).toBe(-1);
    expect(ledgerRows[0]?.balanceAfter).toBe(0);
  });

  it("enforces idempotency for consume and refund without double-charging", async () => {
    const userId = await createUserWithCredits(3);
    const key = `idem:${userId}`;

    const first = await consumeCreditTx(userId, 1, "manual_valuation", key);
    expect(first.alreadyProcessed).toBe(false);
    expect(first.remainingCredits).toBe(2);

    const duplicate = await consumeCreditTx(userId, 1, "manual_valuation", key);
    expect(duplicate.alreadyProcessed).toBe(true);
    expect(duplicate.remainingCredits).toBe(2);
    expect(duplicate.ledgerId).toBe(first.ledgerId);

    const refundKey = `refund:${key}`;
    const refunded = await refundCreditTx(userId, 1, "rollback", refundKey);
    expect(refunded.alreadyProcessed).toBe(false);
    expect(refunded.remainingCredits).toBe(3);

    const dupRefund = await refundCreditTx(userId, 1, "rollback", refundKey);
    expect(dupRefund.alreadyProcessed).toBe(true);
    expect(dupRefund.remainingCredits).toBe(3);
  });

  it("rolls back credit deduction if composite db.transaction fails", async () => {
    const userId = await createUserWithCredits(2);
    const db = await getDb();
    const t = getTables();

    await expect(
      db.transaction(async (tx) => {
        await consumeCreditWithTx(tx, {
          userId,
          cost: 1,
          reason: "manual_valuation",
          idempotencyKey: `tx-fail:${userId}`,
        });
        throw new Error("Simulated downstream insert error");
      }),
    ).rejects.toThrow("Simulated downstream insert error");

    const userRows = await db
      .select({ credits: t.users.credits })
      .from(t.users)
      .where(eq(t.users.id, userId));
    expect(userRows[0]?.credits).toBe(2);

    const ledgerRows = await db
      .select()
      .from(t.creditLedger)
      .where(eq(t.creditLedger.userId, userId));
    expect(ledgerRows).toHaveLength(0);

    // Grant works inside tx
    const grantRes = await db.transaction((tx) =>
      grantCreditWithTx(tx, {
        userId,
        amount: 5,
        reason: "promo_grant",
        idempotencyKey: `grant:${userId}`,
      }),
    );
    expect(grantRes.remainingCredits).toBe(7);
  });
});
