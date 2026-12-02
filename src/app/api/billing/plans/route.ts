import { NextResponse } from "next/server";
import { noStoreJson } from "@/lib/auth/responses";
import { listActivePlans } from "@/lib/billing/plans";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(): Promise<NextResponse> {
  const plans = await listActivePlans();
  return noStoreJson({ plans });
}
