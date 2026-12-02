import { NextResponse } from "next/server";
import { z } from "zod";
import { noStoreJson } from "@/lib/auth/responses";
import {
  fulfillPaymentIntent,
  PaymentIntentNotFoundError,
  verifyWebhookSignature,
} from "@/lib/billing/webhook";
import type { JsonObject } from "@/lib/db/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const WebhookBodySchema = z.strictObject({
  intentId: z.string().trim().min(1).max(120),
  providerEventId: z.string().trim().min(1).max(160),
  status: z.enum(["succeeded", "failed", "cancelled"]),
});

export async function POST(req: Request): Promise<NextResponse> {
  const rawBody = await req.text();
  const signature = req.headers.get("x-webhook-signature");

  if (!verifyWebhookSignature(rawBody, signature)) {
    return NextResponse.json(
      { error: "Webhook imzası etibarsızdır", code: "INVALID_SIGNATURE" },
      { status: 401 },
    );
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawBody);
  } catch {
    return NextResponse.json(
      { error: "Yanlış JSON formatı", code: "INVALID_JSON" },
      { status: 400 },
    );
  }

  const parsed = WebhookBodySchema.safeParse(parsedJson);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Webhook məlumatları düzgün deyil", code: "VALIDATION_ERROR" },
      { status: 400 },
    );
  }

  try {
    const result = await fulfillPaymentIntent({
      intentId: parsed.data.intentId,
      providerEventId: parsed.data.providerEventId,
      status: parsed.data.status,
      rawPayload: parsedJson as JsonObject,
    });
    return noStoreJson(result, { status: 200 });
  } catch (err) {
    if (err instanceof PaymentIntentNotFoundError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: 404 },
      );
    }
    throw err;
  }
}
