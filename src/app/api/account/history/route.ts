import { NextResponse } from "next/server";
import { queryValuationHistory, parseHistoryQuery } from "@/lib/account/history";
import { noStoreJson } from "@/lib/auth/responses";
import { authErrorResponse, requireSession } from "@/lib/auth/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request): Promise<NextResponse> {
  try {
    const session = await requireSession(req);
    const query = parseHistoryQuery(new URL(req.url).searchParams);
    const result = await queryValuationHistory(session.userId, query);
    return noStoreJson(result);
  } catch (err) {
    const resp = authErrorResponse(err);
    if (resp) return resp;
    throw err;
  }
}
