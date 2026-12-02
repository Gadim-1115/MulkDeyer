import crypto from "node:crypto";
import path from "node:path";
import { eq } from "drizzle-orm";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { GET as getUploadById } from "@/app/api/uploads/[id]/route";
import { POST as postUpload } from "@/app/api/uploads/route";
import { GUEST_COOKIE_NAME } from "@/lib/auth/guest";
import { createSession, SESSION_COOKIE_NAME } from "@/lib/auth/session";
import { getDb, getTables } from "@/lib/db";
import { MAX_PHOTO_BYTES, resolveStorageDir } from "@/lib/uploads/storage";
import { createIsolatedTestEnv, type IsolatedTestContext } from "../helpers/test-db";

let ctx: IsolatedTestContext;

beforeAll(async () => {
  ctx = await createIsolatedTestEnv();
});

afterAll(async () => {
  await ctx.cleanup();
});

async function createSampleJpegWithExif(): Promise<Buffer> {
  return sharp({
    create: {
      width: 64,
      height: 64,
      channels: 3,
      background: { r: 210, g: 195, b: 175 },
    },
  })
    .withMetadata({
      exif: {
        IFD0: {
          Copyright: "Secret GPS Camera Metadata",
          Make: "TestCam",
        },
      },
    })
    .jpeg({ quality: 90 })
    .toBuffer();
}

async function createSamplePng(): Promise<Buffer> {
  return sharp({
    create: {
      width: 48,
      height: 48,
      channels: 3,
      background: { r: 120, g: 140, b: 160 },
    },
  })
    .png()
    .toBuffer();
}

async function createTestUser(role: "USER" | "ADMIN" = "USER"): Promise<{
  userId: string;
  sessionToken: string;
}> {
  const db = await getDb();
  const t = getTables();
  const userId = crypto.randomUUID();
  const now = new Date();

  await db.insert(t.users).values({
    id: userId,
    email: `upload-${userId}@mulkdeyer.az`,
    passwordHash: "hash",
    fullName: "Upload Tester",
    role,
    planTier: "FREE",
    credits: 5,
    isActive: true,
    createdAt: now,
    updatedAt: now,
  });

  const { token } = await createSession(userId);
  return { userId, sessionToken: token };
}

function extractCookiePair(res: Response, cookieName: string): string | null {
  const setCookies = res.headers.getSetCookie?.() ?? [];
  for (const sc of setCookies) {
    if (sc.startsWith(`${cookieName}=`)) {
      return sc.split(";")[0];
    }
  }
  const single = res.headers.get("set-cookie");
  if (single && single.includes(`${cookieName}=`)) {
    const part = single.split(",").find((p) => p.trim().startsWith(`${cookieName}=`));
    if (part) return part.trim().split(";")[0];
  }
  return null;
}

describe("Photo Uploads & IDOR-Safe Proxy API (F5, Checks #2 & #12)", () => {
  it("stores JPEG/PNG as EXIF-stripped WebP outside public/ and serves with nosniff", async () => {
    const userA = await createTestUser("USER");
    const jpegWithExif = await createSampleJpegWithExif();

    const fd = new FormData();
    fd.append("photos", new File([new Uint8Array(jpegWithExif)], "../../../../etc/passwd/../room.jpg", { type: "image/jpeg" }));

    const uploadReq = new Request("http://localhost:3000/api/uploads", {
      method: "POST",
      headers: {
        Cookie: `${SESSION_COOKIE_NAME}=${userA.sessionToken}`,
      },
      body: fd,
    });

    const uploadRes = await postUpload(uploadReq);
    expect(uploadRes.status).toBe(201);
    const body = (await uploadRes.json()) as {
      photos: Array<{ id: string; url: string; mimeType: string; originalName: string }>;
    };
    expect(body.photos).toHaveLength(1);
    const photo = body.photos[0];
    expect(photo.mimeType).toBe("image/webp");
    expect(photo.url).toBe(`/api/uploads/${photo.id}`);
    expect((photo as Record<string, unknown>).storageKey).toBeUndefined();

    // Verify file stored outside public/
    const storageDir = resolveStorageDir();
    expect(storageDir.startsWith(path.resolve(process.cwd(), "public"))).toBe(false);

    // Owner GET -> 200 with nosniff + stripped EXIF
    const getRes = await getUploadById(
      new Request(`http://localhost:3000/api/uploads/${photo.id}`, {
        headers: { Cookie: `${SESSION_COOKIE_NAME}=${userA.sessionToken}` },
      }),
      { params: Promise.resolve({ id: photo.id }) },
    );
    expect(getRes.status).toBe(200);
    expect(getRes.headers.get("Content-Type")).toBe("image/webp");
    expect(getRes.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(getRes.headers.get("Content-Disposition")).toBe("inline");
    expect(getRes.headers.get("Cache-Control")).toBe("private, max-age=3600");

    const returnedBytes = Buffer.from(await getRes.arrayBuffer());
    const meta = await sharp(returnedBytes).metadata();
    expect(meta.format).toBe("webp");
    expect(meta.exif).toBeUndefined();
  });

  it("rejects SVG, HTML, polyglot .jpg, truncated PNG, >5MB, and >10 files", async () => {
    const { sessionToken } = await createTestUser("USER");
    const authHeaders = { Cookie: `${SESSION_COOKIE_NAME}=${sessionToken}` };

    const badUploads: Array<{ name: string; bytes: Buffer; mime: string }> = [
      {
        name: "xss.svg",
        bytes: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'),
        mime: "image/svg+xml",
      },
      {
        name: "spoof.jpg",
        bytes: Buffer.from("<!doctype html><html><script>alert(1)</script></html>"),
        mime: "image/jpeg",
      },
      {
        name: "polyglot.jpg",
        bytes: Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from("<script>alert(1)</script>")]),
        mime: "image/jpeg",
      },
      {
        name: "broken.png",
        bytes: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x00]),
        mime: "image/png",
      },
      {
        name: "env.env",
        bytes: await createSamplePng(),
        mime: "image/png",
      },
    ];

    for (const bad of badUploads) {
      const fd = new FormData();
      fd.append("photos", new File([new Uint8Array(bad.bytes)], bad.name, { type: bad.mime }));
      const res = await postUpload(
        new Request("http://localhost:3000/api/uploads", {
          method: "POST",
          headers: authHeaders,
          body: fd,
        }),
      );
      expect(res.status).toBe(400);
    }

    // > 5 MB file -> 413
    const tooLargeFd = new FormData();
    tooLargeFd.append(
      "photos",
      new File([new Uint8Array(MAX_PHOTO_BYTES + 1024)], "big.jpg", { type: "image/jpeg" }),
    );
    const largeRes = await postUpload(
      new Request("http://localhost:3000/api/uploads", {
        method: "POST",
        headers: authHeaders,
        body: tooLargeFd,
      }),
    );
    expect(largeRes.status).toBe(413);

    // > 20 files -> 400
    const png = await createSamplePng();
    const tooManyFd = new FormData();
    for (let i = 0; i < 21; i++) {
      tooManyFd.append("photos", new File([new Uint8Array(png)], `p${i}.png`, { type: "image/png" }));
    }
    const manyRes = await postUpload(
      new Request("http://localhost:3000/api/uploads", {
        method: "POST",
        headers: authHeaders,
        body: tooManyFd,
      }),
    );
    expect(manyRes.status).toBe(400);
  });

  it("enforces 401 unauthenticated, 403 IDOR across users/guests, and 200 for Admin or valid shareToken", async () => {
    const userA = await createTestUser("USER");
    const userB = await createTestUser("USER");
    const admin = await createTestUser("ADMIN");
    const png = await createSamplePng();

    // User A upload
    const fdA = new FormData();
    fdA.append("photos", new File([new Uint8Array(png)], "usera.png", { type: "image/png" }));
    const upA = await postUpload(
      new Request("http://localhost:3000/api/uploads", {
        method: "POST",
        headers: { Cookie: `${SESSION_COOKIE_NAME}=${userA.sessionToken}` },
        body: fdA,
      }),
    );
    expect(upA.status).toBe(201);
    const photoAId = ((await upA.json()) as { photo: { id: string } }).photo.id;

    // Anonymous without cookie -> 401
    const anonRes = await getUploadById(
      new Request(`http://localhost:3000/api/uploads/${photoAId}`),
      { params: Promise.resolve({ id: photoAId }) },
    );
    expect(anonRes.status).toBe(401);

    // Tampered guest cookie -> 401
    const tamperedCookieRes = await getUploadById(
      new Request(`http://localhost:3000/api/uploads/${photoAId}`, {
        headers: { Cookie: `${GUEST_COOKIE_NAME}=${"a".repeat(64)}.${"b".repeat(64)}` },
      }),
      { params: Promise.resolve({ id: photoAId }) },
    );
    expect(tamperedCookieRes.status).toBe(401);

    // User B -> 403
    const userBRes = await getUploadById(
      new Request(`http://localhost:3000/api/uploads/${photoAId}`, {
        headers: { Cookie: `${SESSION_COOKIE_NAME}=${userB.sessionToken}` },
      }),
      { params: Promise.resolve({ id: photoAId }) },
    );
    expect(userBRes.status).toBe(403);

    // Admin -> 200
    const adminRes = await getUploadById(
      new Request(`http://localhost:3000/api/uploads/${photoAId}`, {
        headers: { Cookie: `${SESSION_COOKIE_NAME}=${admin.sessionToken}` },
      }),
      { params: Promise.resolve({ id: photoAId }) },
    );
    expect(adminRes.status).toBe(200);

    // Guest A upload
    const fdGuestA = new FormData();
    fdGuestA.append("photos", new File([new Uint8Array(png)], "guesta.png", { type: "image/png" }));
    const upGuestA = await postUpload(
      new Request("http://localhost:3000/api/uploads", {
        method: "POST",
        body: fdGuestA,
      }),
    );
    expect(upGuestA.status).toBe(201);
    const guestACookie = extractCookiePair(upGuestA, GUEST_COOKIE_NAME);
    expect(guestACookie).not.toBeNull();
    const guestAPhotoId = ((await upGuestA.json()) as { photo: { id: string } }).photo.id;

    // Guest A with cookie -> 200
    const guestAGet = await getUploadById(
      new Request(`http://localhost:3000/api/uploads/${guestAPhotoId}`, {
        headers: { Cookie: guestACookie! },
      }),
      { params: Promise.resolve({ id: guestAPhotoId }) },
    );
    expect(guestAGet.status).toBe(200);

    // Guest B (different cookie) -> 403
    const fdGuestB = new FormData();
    fdGuestB.append("photos", new File([new Uint8Array(png)], "guestb.png", { type: "image/png" }));
    const upGuestB = await postUpload(
      new Request("http://localhost:3000/api/uploads", { method: "POST", body: fdGuestB }),
    );
    const guestBCookie = extractCookiePair(upGuestB, GUEST_COOKIE_NAME);
    const guestBGet = await getUploadById(
      new Request(`http://localhost:3000/api/uploads/${guestAPhotoId}`, {
        headers: { Cookie: guestBCookie! },
      }),
      { params: Promise.resolve({ id: guestAPhotoId }) },
    );
    expect(guestBGet.status).toBe(403);

    // shareToken on linked non-revoked valuation -> 200; revoked -> 401
    const db = await getDb();
    const t = getTables();
    const valId = crypto.randomUUID();
    const shareToken = crypto.randomBytes(16).toString("hex");
    await db.insert(t.valuations).values({
      id: valId,
      shareToken,
      userId: userA.userId,
      guestTokenHash: null,
      mode: "manual",
      citySlug: "baki",
      cityNameAz: "Bakı",
      propertyType: "yeni_tikili",
      areaSqm: 80,
      rooms: 2,
      documentType: "cixaris",
      repairLevel: "orta",
      isFurnished: false,
      inputPayload: {},
      minPriceAzn: 180000,
      estimatedPriceAzn: 200000,
      maxPriceAzn: 220000,
      propertyOnlyAzn: 200000,
      furnitureValueAzn: 0,
      pricePerSqmAzn: 2500,
      districtAvgPerSqmAzn: 2500,
      confidenceScore: 80,
      confidenceLabel: "Yüksək etibarlılıq",
      resultPayload: {},
      shareRevokedAt: null,
      createdAt: new Date(),
    });
    await db
      .update(t.uploadedPhotos)
      .set({ valuationId: valId })
      .where(eq(t.uploadedPhotos.id, photoAId));

    const sharedOk = await getUploadById(
      new Request(`http://localhost:3000/api/uploads/${photoAId}?shareToken=${shareToken}`),
      { params: Promise.resolve({ id: photoAId }) },
    );
    expect(sharedOk.status).toBe(200);

    await db
      .update(t.valuations)
      .set({ shareRevokedAt: new Date() })
      .where(eq(t.valuations.id, valId));

    const sharedRevoked = await getUploadById(
      new Request(`http://localhost:3000/api/uploads/${photoAId}?shareToken=${shareToken}`),
      { params: Promise.resolve({ id: photoAId }) },
    );
    expect(sharedRevoked.status).toBe(401);
  });
});
