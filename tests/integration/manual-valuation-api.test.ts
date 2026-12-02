import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { POST as postUpload } from "@/app/api/uploads/route";
import { POST as postManualValuation } from "@/app/api/valuations/manual/route";
import { GUEST_COOKIE_NAME } from "@/lib/auth/guest";
import { createSession, SESSION_COOKIE_NAME } from "@/lib/auth/session";
import { getDb, getTables } from "@/lib/db";
import type { ValuationResult } from "@/types/valuation";
import { createIsolatedTestEnv, type IsolatedTestContext } from "../helpers/test-db";

let ctx: IsolatedTestContext;

beforeAll(async () => {
  ctx = await createIsolatedTestEnv();
});

afterAll(async () => {
  await ctx.cleanup();
});

async function createUser(credits: number): Promise<{
  userId: string;
  sessionToken: string;
}> {
  const db = await getDb();
  const t = getTables();
  const userId = crypto.randomUUID();
  const now = new Date();

  await db.insert(t.users).values({
    id: userId,
    email: `manual-${userId}@mulkdeyer.az`,
    passwordHash: "hash",
    fullName: "Manual Tester",
    role: "USER",
    planTier: "FREE",
    credits,
    isActive: true,
    createdAt: now,
    updatedAt: now,
  });

  const { token } = await createSession(userId);
  return { userId, sessionToken: token };
}

function validManualPayload(overrides: Record<string, unknown> = {}) {
  return {
    cityOrRegion: "baki",
    district: "yasamal",
    microDistrict: "yeni-yasamal",
    metroMinutes: 8,
    propertyType: "yeni_tikili",
    areaSqm: 95,
    rooms: 3,
    floor: 7,
    totalFloors: 16,
    hasElevator: true,
    documentType: "cixaris",
    repairLevel: "yaxsi",
    heatingType: "kombi",
    ceilingHeightM: 3.0,
    buildingAgeYears: 4,
    viewType: "park",
    parkingType: "yeralti_qaraj",
    isMortgageEligible: true,
    isFurnished: true,
    furnitureItems: [
      {
        category: "metbex",
        brandTier: "standart",
        condition: "yaxsi",
        ageYears: 2,
        quantity: 1,
      },
    ],
    ...overrides,
  };
}

function extractCookiePair(res: Response, cookieName: string): string | null {
  const setCookies = res.headers.getSetCookie?.() ?? [];
  for (const sc of setCookies) {
    if (sc.startsWith(`${cookieName}=`)) {
      return sc.split(";")[0];
    }
  }
  return null;
}

describe("POST /api/valuations/manual (F4, F5, F6, F7 & Checks #2, #4, #5, #7, #8, #9)", () => {
  it("rejects tampered/unknown keys via Zod .strict() and invalid physical/cross-field bounds", async () => {
    const { sessionToken } = await createUser(5);
    const authHeaders = {
      "Content-Type": "application/json",
      Cookie: `${SESSION_COOKIE_NAME}=${sessionToken}`,
    };

    const invalidPayloads = [
      // Check #4 / #8 tampering
      validManualPayload({ estimatedPriceAzn: 999999 }),
      validManualPayload({ credits: 100 }),
      validManualPayload({ role: "ADMIN" }),
      // Floor > totalFloors
      validManualPayload({ floor: 18, totalFloors: 16 }),
      // Floor 0 or -1 for residential
      validManualPayload({ floor: 0 }),
      validManualPayload({ floor: -1 }),
      // Missing landSot for heyet_evi
      validManualPayload({ propertyType: "heyet_evi", floor: undefined, totalFloors: undefined }),
      // Missing buildingProject for kohne_tikili
      validManualPayload({ propertyType: "kohne_tikili" }),
      // Mortgage without cixaris
      validManualPayload({ documentType: "muqavile", isMortgageEligible: true }),
      // Unfurnished with furnitureItems
      validManualPayload({ isFurnished: false }),
      // Cross-district mismatch (sebail + ag-seher)
      validManualPayload({ district: "sebail", microDistrict: "ag-seher" }),
    ];

    for (const payload of invalidPayloads) {
      const res = await postManualValuation(
        new Request("http://localhost:3000/api/valuations/manual", {
          method: "POST",
          headers: authHeaders,
          body: JSON.stringify(payload),
        }),
      );
      expect(res.status).toBe(400);
    }
  });

  it("consumes 1 credit atomically, links uploaded photo, persists valuation, and returns 402 at 0 credits", async () => {
    const user = await createUser(1);
    const png = await sharp({
      create: {
        width: 80,
        height: 80,
        channels: 3,
        background: { r: 235, g: 228, b: 215 },
      },
    })
      .png()
      .toBuffer();

    const fd = new FormData();
    fd.append("photos", new File([new Uint8Array(png)], "interior.png", { type: "image/png" }));
    const upRes = await postUpload(
      new Request("http://localhost:3000/api/uploads", {
        method: "POST",
        headers: { Cookie: `${SESSION_COOKIE_NAME}=${user.sessionToken}` },
        body: fd,
      }),
    );
    expect(upRes.status).toBe(201);
    const photoId = ((await upRes.json()) as { photo: { id: string } }).photo.id;

    // First valuation succeeds (1 -> 0 credits)
    const valRes = await postManualValuation(
      new Request("http://localhost:3000/api/valuations/manual", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `${SESSION_COOKIE_NAME}=${user.sessionToken}`,
        },
        body: JSON.stringify(validManualPayload({ photoIds: [photoId] })),
      }),
    );
    expect(valRes.status).toBe(201);
    const body = (await valRes.json()) as {
      valuationId: string;
      mode: string;
      remainingCredits: number;
      result: ValuationResult;
    };

    expect(body.mode).toBe("authenticated");
    expect(body.remainingCredits).toBe(0);
    expect(body.result.photoAnalysis).not.toBeNull();
    expect(body.result.propertyOnlyAzn + body.result.furnitureValueAzn).toBe(
      body.result.estimatedPriceAzn,
    );

    const propertySteps = body.result.waterfall.filter((s) => s.category !== "furniture");
    const propSum = propertySteps.reduce((acc, s) => acc + s.deltaAzn, 0);
    expect(propSum).toBe(body.result.propertyOnlyAzn);

    // Photo is linked to valuationId in DB
    const db = await getDb();
    const t = getTables();
    const linked = await db
      .select({ valuationId: t.uploadedPhotos.valuationId })
      .from(t.uploadedPhotos)
      .where(eq(t.uploadedPhotos.id, photoId));
    expect(linked[0]?.valuationId).toBe(body.valuationId);

    // Second valuation with 0 credits -> 402
    const secondRes = await postManualValuation(
      new Request("http://localhost:3000/api/valuations/manual", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `${SESSION_COOKIE_NAME}=${user.sessionToken}`,
        },
        body: JSON.stringify(validManualPayload()),
      }),
    );
    expect(secondRes.status).toBe(402);
    const errBody = (await secondRes.json()) as { code: string };
    expect(errBody.code).toBe("INSUFFICIENT_CREDITS");
  });

  it("blocks IDOR when User B references User A's photoId", async () => {
    const userA = await createUser(5);
    const userB = await createUser(5);
    const png = await sharp({
      create: { width: 40, height: 40, channels: 3, background: { r: 200, g: 200, b: 200 } },
    })
      .png()
      .toBuffer();

    const fd = new FormData();
    fd.append("photos", new File([new Uint8Array(png)], "a.png", { type: "image/png" }));
    const upRes = await postUpload(
      new Request("http://localhost:3000/api/uploads", {
        method: "POST",
        headers: { Cookie: `${SESSION_COOKIE_NAME}=${userA.sessionToken}` },
        body: fd,
      }),
    );
    const photoAId = ((await upRes.json()) as { photo: { id: string } }).photo.id;

    const idorRes = await postManualValuation(
      new Request("http://localhost:3000/api/valuations/manual", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `${SESSION_COOKIE_NAME}=${userB.sessionToken}`,
        },
        body: JSON.stringify(validManualPayload({ photoIds: [photoAId] })),
      }),
    );
    expect(idorRes.status).toBe(403);

    // Ensure User B was NOT charged any credit
    const db = await getDb();
    const t = getTables();
    const userBRows = await db
      .select({ credits: t.users.credits })
      .from(t.users)
      .where(eq(t.users.id, userB.userId));
    expect(userBRows[0]?.credits).toBe(5);
  });

  it("supports guest preview with signed cookie and enforces rate limit 429", async () => {
    // First guest request issues signed cookie
    const res1 = await postManualValuation(
      new Request("http://localhost:3000/api/valuations/manual", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for": "198.51.100.77",
        },
        body: JSON.stringify(validManualPayload()),
      }),
    );
    expect(res1.status).toBe(201);
    const guestCookie = extractCookiePair(res1, GUEST_COOKIE_NAME);
    expect(guestCookie).not.toBeNull();

    // 4 more requests allowed (total 5)
    for (let i = 0; i < 4; i++) {
      const r = await postManualValuation(
        new Request("http://localhost:3000/api/valuations/manual", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-forwarded-for": "198.51.100.77",
            Cookie: guestCookie!,
          },
          body: JSON.stringify(validManualPayload()),
        }),
      );
      expect(r.status).toBe(201);
    }

    // 6th request with same guest token -> 429
    const blocked = await postManualValuation(
      new Request("http://localhost:3000/api/valuations/manual", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for": "198.51.100.77",
          Cookie: guestCookie!,
        },
        body: JSON.stringify(validManualPayload()),
      }),
    );
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("Retry-After")).toBeTruthy();
  });
});
