import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { POST as postForgot } from "@/app/api/auth/forgot-password/route";
import { POST as postLogin } from "@/app/api/auth/login/route";
import { POST as postLogout } from "@/app/api/auth/logout/route";
import { GET as getMe } from "@/app/api/auth/me/route";
import { POST as postRegister } from "@/app/api/auth/register/route";
import { POST as postReset } from "@/app/api/auth/reset-password/route";
import { POST as postPassword } from "@/app/api/account/password/route";
import { GET as getHistory } from "@/app/api/account/history/route";
import {
  GET as getFavorites,
  POST as postFavorite,
} from "@/app/api/account/favorites/route";
import { DELETE as deleteFavorite } from "@/app/api/account/favorites/[id]/route";
import {
  GET as getProfile,
  PATCH as patchProfile,
} from "@/app/api/account/profile/route";
import {
  DELETE as deleteValuation,
  GET as getValuation,
} from "@/app/api/valuations/[id]/route";
import {
  DELETE as deleteShare,
  POST as postShare,
} from "@/app/api/valuations/[id]/share/route";
import { GET as getExport } from "@/app/api/valuations/[id]/export/route";
import { POST as postManual } from "@/app/api/valuations/manual/route";
import { SESSION_COOKIE_NAME } from "@/lib/auth/session";
import { getDb, getTables } from "@/lib/db";
import { isNull } from "drizzle-orm";
import { createIsolatedTestEnv, type IsolatedTestContext } from "../helpers/test-db";

let ctx: IsolatedTestContext;
let resetSink: string;

beforeAll(async () => {
  process.env.AUTH_REGISTER_IP_LIMIT = "1000";
  process.env.AUTH_LOGIN_IP_LIMIT = "1000";
  process.env.AUTH_FORGOT_IP_LIMIT = "1000";
  process.env.AUTH_RESET_IP_LIMIT = "1000";
  resetSink = path.join(os.tmpdir(), `mulkdeyer-reset-${crypto.randomUUID()}.log`);
  process.env.E2E_RESET_TOKEN_LOG = resetSink;
  ctx = await createIsolatedTestEnv();
});

afterAll(async () => {
  delete process.env.E2E_RESET_TOKEN_LOG;
  try {
    fs.rmSync(resetSink, { force: true });
  } catch {
    // ignore
  }
  await ctx.cleanup();
});

function jsonReq(
  url: string,
  method: string,
  body?: unknown,
  headers: Record<string, string> = {},
): Request {
  return new Request(`http://localhost${url}`, {
    method,
    headers: { "Content-Type": "application/json", ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function cookieFrom(res: Response): string {
  const raw = res.headers.getSetCookie?.() ?? [];
  const pair = raw.find((c) => c.startsWith(`${SESSION_COOKIE_NAME}=`));
  return pair ? pair.split(";")[0] : "";
}

function uniqueEmail(prefix = "u"): string {
  return `${prefix}_${crypto.randomBytes(5).toString("hex")}@mulkdeyer.test`;
}

async function register(email = uniqueEmail(), password = "StrongPass!234") {
  const res = await postRegister(
    jsonReq("/api/auth/register", "POST", { fullName: "Test İstifadəçi", email, password }),
  );
  return { res, email, password, cookie: cookieFrom(res) };
}

function authed(cookie: string, extra: Record<string, string> = {}) {
  return { Cookie: cookie, ...extra };
}

function params(id: string) {
  return { params: Promise.resolve({ id }) };
}

const MANUAL = {
  cityOrRegion: "baki",
  district: "yasamal",
  microDistrict: "yeni-yasamal",
  propertyType: "yeni_tikili",
  areaSqm: 95,
  rooms: 3,
  floor: 7,
  totalFloors: 16,
  documentType: "cixaris",
  repairLevel: "yaxsi",
  isFurnished: false,
};

async function createValuation(cookie: string): Promise<string> {
  const res = await postManual(jsonReq("/api/valuations/manual", "POST", MANUAL, authed(cookie)));
  expect(res.status).toBe(201);
  return ((await res.json()) as { valuationId: string }).valuationId;
}

describe("auth API (F10 & Checks #1, #8, #9)", () => {
  it("registers with 5 welcome credits, ledger entry, session cookie flags and no secret leakage", async () => {
    const { res, cookie } = await register();
    expect(res.status).toBe(201);
    const raw = await res.text();
    expect(raw).not.toContain("passwordHash");
    const body = JSON.parse(raw) as { user: { role: string; planTier: string; credits: number } };
    expect(body.user).toMatchObject({ role: "USER", planTier: "FREE", credits: 5 });

    const setCookie = (res.headers.getSetCookie?.() ?? []).join(";").toLowerCase();
    expect(setCookie).toContain("httponly");
    expect(setCookie).toContain("samesite=lax");

    const db = await getDb();
    const t = getTables();
    const ledger = await db.select().from(t.creditLedger);
    expect(ledger.some((l) => l.reason === "welcome_bonus" && l.delta === 5)).toBe(true);

    const me = await getMe(jsonReq("/api/auth/me", "GET", undefined, authed(cookie)));
    expect(me.status).toBe(200);
  });

  it("rejects mass assignment, weak passwords, bad e-mails and case-insensitive duplicates", async () => {
    const mass = await postRegister(
      jsonReq("/api/auth/register", "POST", {
        fullName: "Attacker",
        email: uniqueEmail("mass"),
        password: "StrongPass!234",
        role: "ADMIN",
        credits: 9999,
        planTier: "AGENCY",
      }),
    );
    expect(mass.status).toBe(400);

    const weak = await postRegister(
      jsonReq("/api/auth/register", "POST", {
        fullName: "Weak",
        email: uniqueEmail("weak"),
        password: "12345",
      }),
    );
    expect(weak.status).toBe(400);

    const bad = await postRegister(
      jsonReq("/api/auth/register", "POST", {
        fullName: "Bad",
        email: "not-an-email",
        password: "StrongPass!234",
      }),
    );
    expect(bad.status).toBe(400);

    const first = await register();
    expect(first.res.status).toBe(201);
    const dup = await postRegister(
      jsonReq("/api/auth/register", "POST", {
        fullName: "Dup",
        email: first.email.toUpperCase(),
        password: "StrongPass!234",
      }),
    );
    expect(dup.status).toBe(409);
  });

  it("rejects cross-origin state-changing requests (CSRF defence)", async () => {
    const res = await postRegister(
      jsonReq(
        "/api/auth/register",
        "POST",
        { fullName: "Evil", email: uniqueEmail("csrf"), password: "StrongPass!234" },
        { Origin: "https://evil.example", Host: "localhost" },
      ),
    );
    expect(res.status).toBe(403);
  });

  it("returns identical 401 bodies for wrong password and unknown e-mail, then 429 lockout", async () => {
    const { email } = await register();
    const ipHeaders = { "x-forwarded-for": "10.9.8.7" };

    const wrong = await postLogin(
      jsonReq("/api/auth/login", "POST", { email, password: "WrongPassword!999" }, ipHeaders),
    );
    const unknown = await postLogin(
      jsonReq(
        "/api/auth/login",
        "POST",
        { email: uniqueEmail("nobody"), password: "WrongPassword!999" },
        ipHeaders,
      ),
    );
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(await wrong.text()).toBe(await unknown.text());

    let lockedAt = -1;
    for (let i = 0; i < 15; i += 1) {
      const res = await postLogin(
        jsonReq("/api/auth/login", "POST", { email, password: `Bad!Pass${i}` }, ipHeaders),
      );
      if (res.status === 429) {
        lockedAt = i;
        expect(res.headers.get("retry-after")).toBeTruthy();
        break;
      }
      expect(res.status).toBe(401);
    }
    expect(lockedAt).toBeGreaterThanOrEqual(0);
  });

  it("logs in, protects /me, and invalidates the session server-side on logout", async () => {
    const { email, password } = await register();
    const login = await postLogin(
      jsonReq("/api/auth/login", "POST", { email, password }, { "x-forwarded-for": "10.1.1.1" }),
    );
    expect(login.status).toBe(200);
    const cookie = cookieFrom(login);
    expect(cookie).toMatch(/mulkdeyer_session=[a-f0-9]{64}/);

    const anon = await getMe(jsonReq("/api/auth/me", "GET"));
    expect(anon.status).toBe(401);

    const out = await postLogout(jsonReq("/api/auth/logout", "POST", undefined, authed(cookie)));
    expect(out.status).toBe(200);

    const replay = await getMe(jsonReq("/api/auth/me", "GET", undefined, authed(cookie)));
    expect(replay.status).toBe(401);
    const hist = await getHistory(jsonReq("/api/account/history", "GET", undefined, authed(cookie)));
    expect(hist.status).toBe(401);
  });

  it("forgot-password is enumeration-safe; reset token is single-use and revokes sessions", async () => {
    const { email, password, cookie } = await register();
    const missing = uniqueEmail("missing");

    const f1 = await postForgot(
      jsonReq("/api/auth/forgot-password", "POST", { email }, { "x-forwarded-for": "10.2.2.2" }),
    );
    const f2 = await postForgot(
      jsonReq(
        "/api/auth/forgot-password",
        "POST",
        { email: missing },
        { "x-forwarded-for": "10.2.2.3" },
      ),
    );
    expect(f1.status).toBe(200);
    expect(f2.status).toBe(200);
    expect(await f1.text()).toBe(await f2.text());

    const lines = fs.readFileSync(resetSink, "utf8").trim().split(/\r?\n/);
    const entry = lines
      .map((l) => JSON.parse(l) as { email: string; token: string })
      .reverse()
      .find((l) => l.email === email);
    expect(entry?.token).toBeTruthy();
    expect(lines.some((l) => l.includes(missing))).toBe(false);

    const bad = await postReset(
      jsonReq("/api/auth/reset-password", "POST", {
        token: "invalid-random-reset-token-000000",
        password: "NewStrongPass!567",
      }),
    );
    expect(bad.status).toBe(400);

    const ok = await postReset(
      jsonReq("/api/auth/reset-password", "POST", {
        token: entry!.token,
        password: "NewStrongPass!567",
      }),
    );
    expect(ok.status).toBe(200);

    const replay = await postReset(
      jsonReq("/api/auth/reset-password", "POST", {
        token: entry!.token,
        password: "AnotherStrongPass!789",
      }),
    );
    expect(replay.status).toBe(400);

    // old session revoked, old password rejected, new password accepted
    const stale = await getMe(jsonReq("/api/auth/me", "GET", undefined, authed(cookie)));
    expect(stale.status).toBe(401);
    const ipHeaders = { "x-forwarded-for": "10.3.3.3" };
    const oldLogin = await postLogin(
      jsonReq("/api/auth/login", "POST", { email, password }, ipHeaders),
    );
    expect(oldLogin.status).toBe(401);
    const newLogin = await postLogin(
      jsonReq("/api/auth/login", "POST", { email, password: "NewStrongPass!567" }, ipHeaders),
    );
    expect(newLogin.status).toBe(200);
  });

  it("expired reset tokens are rejected", async () => {
    const { email } = await register();
    await postForgot(
      jsonReq("/api/auth/forgot-password", "POST", { email }, { "x-forwarded-for": "10.4.4.4" }),
    );
    const lines = fs.readFileSync(resetSink, "utf8").trim().split(/\r?\n/);
    const entry = lines
      .map((l) => JSON.parse(l) as { email: string; token: string })
      .reverse()
      .find((l) => l.email === email)!;

    const db = await getDb();
    const t = getTables();
    await db
      .update(t.passwordResetTokens)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(isNull(t.passwordResetTokens.usedAt));
    const res = await postReset(
      jsonReq("/api/auth/reset-password", "POST", {
        token: entry.token,
        password: "NewStrongPass!567",
      }),
    );
    expect(res.status).toBe(400);
  });
});

describe("account API (F11 & Checks #2, #8, #11, #14)", () => {
  it("updates profile via allowlist only and rejects privileged fields", async () => {
    const { cookie } = await register();
    const ok = await patchProfile(
      jsonReq("/api/account/profile", "PATCH", { fullName: "Aysel Məmmədova" }, authed(cookie)),
    );
    expect(ok.status).toBe(200);
    const prof = await getProfile(jsonReq("/api/account/profile", "GET", undefined, authed(cookie)));
    expect(await prof.text()).toContain("Aysel Məmmədova");

    const mass = await patchProfile(
      jsonReq(
        "/api/account/profile",
        "PATCH",
        { fullName: "Valid", role: "ADMIN", credits: 9999, planTier: "AGENCY" },
        authed(cookie),
      ),
    );
    expect(mass.status).toBe(400);
    const me = (await (
      await getMe(jsonReq("/api/auth/me", "GET", undefined, authed(cookie)))
    ).json()) as { user: { role: string; credits: number; planTier: string } };
    expect(me.user).toMatchObject({ role: "USER", credits: 5, planTier: "FREE" });
  });

  it("changes password with current-password verification and revokes other sessions", async () => {
    const { email, password, cookie } = await register();
    const other = await postLogin(
      jsonReq("/api/auth/login", "POST", { email, password }, { "x-forwarded-for": "10.5.5.5" }),
    );
    const otherCookie = cookieFrom(other);

    const wrong = await postPassword(
      jsonReq(
        "/api/account/password",
        "POST",
        { currentPassword: "Nope!12345", newPassword: "BrandNewPass!987" },
        authed(cookie),
      ),
    );
    expect(wrong.status).toBe(401);

    const ok = await postPassword(
      jsonReq(
        "/api/account/password",
        "POST",
        { currentPassword: password, newPassword: "BrandNewPass!987" },
        authed(cookie),
      ),
    );
    expect(ok.status).toBe(200);
    expect((await getMe(jsonReq("/api/auth/me", "GET", undefined, authed(cookie)))).status).toBe(200);
    expect(
      (await getMe(jsonReq("/api/auth/me", "GET", undefined, authed(otherCookie)))).status,
    ).toBe(401);
  });

  it("history: scoped to owner, allowlisted sorting, injection payloads are inert", async () => {
    const a = await register();
    const b = await register();
    await createValuation(a.cookie);
    await createValuation(a.cookie);

    const hist = await getHistory(
      jsonReq("/api/account/history?sort=estimatedPriceAzn&dir=asc", "GET", undefined, authed(a.cookie)),
    );
    expect(hist.status).toBe(200);
    const body = (await hist.json()) as { items: Array<{ estimatedPriceAzn: number }>; total: number };
    expect(body.total).toBe(2);
    expect(body.items[0].estimatedPriceAzn).toBeLessThanOrEqual(body.items[1].estimatedPriceAzn);

    const other = (await (
      await getHistory(jsonReq("/api/account/history", "GET", undefined, authed(b.cookie)))
    ).json()) as { total: number };
    expect(other.total).toBe(0);

    for (const q of [
      `sort=${encodeURIComponent("estimatedPriceAzn; DROP TABLE users;--")}`,
      "sort=passwordHash",
      `search=${encodeURIComponent("' OR 1=1 --")}`,
      `city=${encodeURIComponent("Bakı' OR '1'='1")}`,
    ]) {
      const res = await getHistory(
        jsonReq(`/api/account/history?${q}`, "GET", undefined, authed(a.cookie)),
      );
      expect([200, 400]).toContain(res.status);
      const text = await res.text();
      expect(text).not.toMatch(/SQLITE|syntax error|passwordHash/i);
    }
    const after = await getMe(jsonReq("/api/auth/me", "GET", undefined, authed(a.cookie)));
    expect(after.status).toBe(200);
  });

  it("blocks cross-user IDOR on valuation read/delete/share/export/favorites", async () => {
    const a = await register();
    const b = await register();
    const valId = await createValuation(a.cookie);

    expect(
      (await getValuation(jsonReq(`/api/valuations/${valId}`, "GET", undefined, authed(b.cookie)), params(valId)))
        .status,
    ).toBe(404);
    expect(
      (
        await deleteValuation(
          jsonReq(`/api/valuations/${valId}`, "DELETE", undefined, authed(b.cookie)),
          params(valId),
        )
      ).status,
    ).toBe(404);
    expect(
      (
        await postShare(
          jsonReq(`/api/valuations/${valId}/share`, "POST", undefined, authed(b.cookie)),
          params(valId),
        )
      ).status,
    ).toBe(404);
    expect(
      (
        await getExport(
          jsonReq(`/api/valuations/${valId}/export`, "GET", undefined, authed(b.cookie)),
          params(valId),
        )
      ).status,
    ).toBe(404);
    expect(
      (
        await postFavorite(
          jsonReq("/api/account/favorites", "POST", { valuationId: valId, note: "x" }, authed(b.cookie)),
        )
      ).status,
    ).toBe(404);

    const own = await getValuation(
      jsonReq(`/api/valuations/${valId}`, "GET", undefined, authed(a.cookie)),
      params(valId),
    );
    expect(own.status).toBe(200);
    const ownBody = await own.text();
    expect(ownBody).not.toMatch(/guestTokenHash|passwordHash|storageKey/);
  });

  it("favorites: create, list, IDOR-safe delete and stored-XSS payloads kept as inert text", async () => {
    const a = await register();
    const b = await register();
    const valId = await createValuation(a.cookie);
    const note = '<img src=x onerror="window.__xss=1">Qeyd';

    const created = await postFavorite(
      jsonReq("/api/account/favorites", "POST", { valuationId: valId, note }, authed(a.cookie)),
    );
    expect(created.status).toBe(201);
    const { id: favId } = (await created.json()) as { id: string };

    const list = (await (
      await getFavorites(jsonReq("/api/account/favorites", "GET", undefined, authed(a.cookie)))
    ).json()) as { items: Array<{ id: string; note: string }> };
    expect(list.items).toHaveLength(1);
    expect(list.items[0].note).toBe(note); // stored verbatim; React escapes on render

    expect(
      (
        await deleteFavorite(
          jsonReq(`/api/account/favorites/${favId}`, "DELETE", undefined, authed(b.cookie)),
          params(favId),
        )
      ).status,
    ).toBe(404);
    expect(
      (
        await deleteFavorite(
          jsonReq(`/api/account/favorites/${favId}`, "DELETE", undefined, authed(a.cookie)),
          params(favId),
        )
      ).status,
    ).toBe(200);
  });

  it("share link: owner creates it, token is high-entropy, revocation + deletion work", async () => {
    const a = await register();
    const valId = await createValuation(a.cookie);

    const shared = await postShare(
      jsonReq(`/api/valuations/${valId}/share`, "POST", undefined, authed(a.cookie)),
      params(valId),
    );
    expect(shared.status).toBe(201);
    const { shareToken } = (await shared.json()) as { shareToken: string };
    expect(shareToken).toMatch(/^[a-f0-9]{48}$/);

    const revoked = await deleteShare(
      jsonReq(`/api/valuations/${valId}/share`, "DELETE", undefined, authed(a.cookie)),
      params(valId),
    );
    expect(revoked.status).toBe(200);

    const exportRes = await getExport(
      jsonReq(`/api/valuations/${valId}/export`, "GET", undefined, authed(a.cookie)),
      params(valId),
    );
    expect(exportRes.status).toBe(200);
    const exportRaw = await exportRes.text();
    expect(exportRaw).toContain(valId);
    expect(exportRaw).not.toMatch(/storageKey|passwordHash|guestTokenHash/);

    const del = await deleteValuation(
      jsonReq(`/api/valuations/${valId}`, "DELETE", undefined, authed(a.cookie)),
      params(valId),
    );
    expect(del.status).toBe(200);
    const gone = await getValuation(
      jsonReq(`/api/valuations/${valId}`, "GET", undefined, authed(a.cookie)),
      params(valId),
    );
    expect(gone.status).toBe(404);
  });
});
