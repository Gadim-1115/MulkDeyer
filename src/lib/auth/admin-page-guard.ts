import "server-only";
import { redirect } from "next/navigation";
import {
  ForbiddenError,
  requireAdmin,
  UnauthorizedError,
  type SessionContext,
} from "@/lib/auth/session";

export type AdminPageCheck =
  | { status: "ok"; session: SessionContext }
  | { status: "forbidden" };

export async function checkAdminPageAccess(nextPath = "/admin"): Promise<AdminPageCheck> {
  try {
    const session = await requireAdmin();
    return { status: "ok", session };
  } catch (err) {
    if (err instanceof ForbiddenError) {
      return { status: "forbidden" };
    }
    if (err instanceof UnauthorizedError) {
      redirect(`/giris?next=${encodeURIComponent(nextPath)}`);
    }
    redirect(`/giris?next=${encodeURIComponent(nextPath)}`);
  }
}

export async function requireAdminSessionForPage(): Promise<SessionContext | null> {
  try {
    return await requireAdmin();
  } catch {
    return null;
  }
}
