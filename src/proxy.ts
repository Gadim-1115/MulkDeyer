import { NextRequest, NextResponse } from "next/server";

const SESSION_COOKIE_NAME = "mulkdeyer_session";
const TOKEN_HEX_REGEX = /^[a-f0-9]{64}$/;

function isSafeRedirectPath(path: string): boolean {
  return path.startsWith("/") && !path.startsWith("//") && !path.startsWith("/\\");
}

function buildContentSecurityPolicy(): string {
  const isDev = process.env.NODE_ENV === "development";
  return [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    "connect-src 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join("; ");
}

function applySecurityHeaders(res: NextResponse): NextResponse {
  res.headers.set("X-Content-Type-Options", "nosniff");
  res.headers.set("X-Frame-Options", "DENY");
  res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  res.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  res.headers.set("X-XSS-Protection", "0");
  res.headers.set("Content-Security-Policy", buildContentSecurityPolicy());
  return res;
}

export function proxy(request: NextRequest): NextResponse {
  const { pathname, search } = request.nextUrl;

  const isProtectedPage =
    (pathname === "/admin" ||
      pathname.startsWith("/admin/") ||
      pathname === "/hesabim" ||
      pathname.startsWith("/hesabim/")) &&
    !pathname.startsWith("/api/");

  if (isProtectedPage) {
    const token = request.cookies.get(SESSION_COOKIE_NAME)?.value ?? "";
    if (!TOKEN_HEX_REGEX.test(token)) {
      const loginUrl = new URL("/giris", request.url);
      const nextTarget = `${pathname}${search}`;
      if (isSafeRedirectPath(nextTarget)) {
        loginUrl.searchParams.set("next", nextTarget);
      }
      return applySecurityHeaders(NextResponse.redirect(loginUrl, 307));
    }
  }

  return applySecurityHeaders(NextResponse.next());
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
