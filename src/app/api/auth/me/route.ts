import { NextResponse } from "next/server";
import { noStoreJson } from "@/lib/auth/responses";
import { authErrorResponse, requireSession } from "@/lib/auth/session";
import { getUserDtoById } from "@/lib/auth/users";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request): Promise<NextResponse> {
  try {
    const session = await requireSession(req);
    const user = await getUserDtoById(session.userId);
    if (!user) {
      return NextResponse.json(
        { error: "Giriş tələb olunur", code: "UNAUTHORIZED" },
        { status: 401 },
      );
    }
    return noStoreJson({ user });
  } catch (err) {
    const resp = authErrorResponse(err);
    if (resp) return resp;
    throw err;
  }
}
