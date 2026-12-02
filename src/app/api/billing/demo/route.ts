import type { NextResponse } from "next/server";
import { handleDemoCheckout } from "@/lib/billing/demo-handler";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request): Promise<NextResponse> {
  return handleDemoCheckout(req);
}
