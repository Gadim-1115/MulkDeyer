import "server-only";
import crypto from "node:crypto";
import { cookies } from "next/headers";
import type { NextResponse } from "next/server";
import { sha256Hex } from "@/lib/auth/password";
import type { SessionContext } from "@/lib/auth/session";
import { getEnv } from "@/lib/env";

export const GUEST_COOKIE_NAME = "mulkdeyer_guest";
export const GUEST_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

const HEX_64_REGEX = /^[a-f0-9]{64}$/;

function computeGuestHmac(guestIdHex: string): string {
  return crypto
    .createHmac("sha256", getEnv().SESSION_SECRET)
    .update(`guest:${guestIdHex}`, "utf8")
    .digest("hex");
}

export function issueGuestIdentity(): {
  guestId: string;
  guestTokenHash: string;
  cookieValue: string;
} {
  const guestId = crypto.randomBytes(32).toString("hex");
  const sig = computeGuestHmac(guestId);
  return {
    guestId,
    guestTokenHash: sha256Hex(guestId),
    cookieValue: `${guestId}.${sig}`,
  };
}

export function verifyGuestToken(
  rawValue: string | null | undefined,
): { guestId: string; guestTokenHash: string } | null {
  if (!rawValue || typeof rawValue !== "string") {
    return null;
  }

  const trimmed = rawValue.trim();
  const dotIdx = trimmed.indexOf(".");
  if (dotIdx === -1 || trimmed.indexOf(".", dotIdx + 1) !== -1) {
    return null;
  }

  const guestId = trimmed.slice(0, dotIdx);
  const sigHex = trimmed.slice(dotIdx + 1);

  if (!HEX_64_REGEX.test(guestId) || !HEX_64_REGEX.test(sigHex)) {
    return null;
  }

  const expectedHex = computeGuestHmac(guestId);
  const sigBuf = Buffer.from(sigHex, "hex");
  const expectedBuf = Buffer.from(expectedHex, "hex");
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  return {
    guestId,
    guestTokenHash: sha256Hex(guestId),
  };
}

export function parseGuestCookieFromRequest(req: Request): string | null {
  const cookieHeader = req.headers.get("cookie");
  if (!cookieHeader) return null;

  const parts = cookieHeader.split(";");
  for (const part of parts) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key === GUEST_COOKIE_NAME) {
      const raw = part.slice(idx + 1).trim();
      try {
        return decodeURIComponent(raw);
      } catch {
        return raw;
      }
    }
  }
  return null;
}

export async function getVerifiedGuestTokenHash(req?: Request): Promise<string | null> {
  let raw: string | null = null;
  if (req) {
    raw = parseGuestCookieFromRequest(req);
  } else {
    try {
      const cookieStore = await cookies();
      raw = cookieStore.get(GUEST_COOKIE_NAME)?.value ?? null;
    } catch {
      raw = null;
    }
  }

  const verified = verifyGuestToken(raw);
  return verified ? verified.guestTokenHash : null;
}

export function resolveOrIssueGuestIdentity(req: Request): {
  guestTokenHash: string;
  newCookieToken: string | null;
} {
  const raw = parseGuestCookieFromRequest(req);
  const verified = verifyGuestToken(raw);
  if (verified) {
    return {
      guestTokenHash: verified.guestTokenHash,
      newCookieToken: null,
    };
  }

  const issued = issueGuestIdentity();
  return {
    guestTokenHash: issued.guestTokenHash,
    newCookieToken: issued.cookieValue,
  };
}

export function attachGuestCookie(res: NextResponse, signedToken: string): NextResponse {
  res.cookies.set({
    name: GUEST_COOKIE_NAME,
    value: signedToken,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: GUEST_TTL_SECONDS,
  });
  return res;
}

export function canAccessOwnedRecord(
  record: { userId: string | null; guestTokenHash: string | null },
  session: SessionContext | null,
  guestHash: string | null,
): boolean {
  if (session?.role === "ADMIN") {
    return true;
  }

  if (record.userId !== null) {
    return Boolean(session && session.userId === record.userId);
  }

  if (record.guestTokenHash !== null && guestHash !== null) {
    const a = Buffer.from(record.guestTokenHash, "utf8");
    const b = Buffer.from(guestHash, "utf8");
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }

  return false;
}
