import "server-only";
import { redirect } from "next/navigation";
import { getOptionalSession, type SessionContext } from "@/lib/auth/session";

/** Server-component guard: authoritative check (the proxy only does a cheap cookie-shape pre-check). */
export async function requirePageSession(nextPath: string): Promise<SessionContext> {
  const session = await getOptionalSession().catch(() => null);
  if (!session) {
    redirect(`/giris?next=${encodeURIComponent(nextPath)}`);
  }
  return session;
}
