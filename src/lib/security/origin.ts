import "server-only";
import { NextResponse } from "next/server";
import { getEnv } from "@/lib/env";

function hostOf(value: string): string | null {
  try {
    return new URL(value).host.toLowerCase();
  } catch {
    return null;
  }
}

/**
 * CSRF defence-in-depth for cookie-authenticated, state-changing endpoints.
 * Browsers always attach `Origin` to cross-site POST/PATCH/DELETE; if present it must
 * match this deployment's host. Non-browser clients (no Origin) are allowed because
 * they cannot ride on a victim's ambient cookies.
 */
export function sameOriginViolation(req: Request): NextResponse | null {
  const origin = req.headers.get("origin");
  if (!origin) return null;

  const originHost = hostOf(origin);
  if (!originHost) {
    return NextResponse.json(
      { error: "Sorğunun mənbəyi yoxlanıla bilmədi", code: "BAD_ORIGIN" },
      { status: 403 },
    );
  }

  const allowed = new Set<string>();
  const hostHeader = req.headers.get("host");
  if (hostHeader) allowed.add(hostHeader.toLowerCase());
  const forwardedHost = req.headers.get("x-forwarded-host");
  if (forwardedHost) allowed.add(forwardedHost.split(",")[0].trim().toLowerCase());
  const appHost = hostOf(getEnv().NEXT_PUBLIC_APP_URL);
  if (appHost) allowed.add(appHost);

  if (!allowed.has(originHost)) {
    return NextResponse.json(
      { error: "Sorğunun mənbəyi icazəli deyil", code: "BAD_ORIGIN" },
      { status: 403 },
    );
  }
  return null;
}
