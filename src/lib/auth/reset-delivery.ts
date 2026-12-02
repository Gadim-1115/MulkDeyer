import "server-only";
import fs from "node:fs";
import { getEnv } from "@/lib/env";

/**
 * Password-reset delivery.
 *
 * No SMTP / e-mail provider is wired in this build. Behaviour:
 *  - development/test: the token is written as one JSON line to `E2E_RESET_TOKEN_LOG`
 *    (when set) and the reset link is printed to the server console.
 *  - production: the token is NEVER logged or returned. Only a metadata line is emitted so
 *    operators can see the request happened. Connect an e-mail provider here before launch
 *    (see DEPLOYMENT.md "E-poçt göndərişi").
 */
export async function deliverPasswordReset(params: {
  email: string;
  token: string;
}): Promise<void> {
  const env = getEnv();
  if (env.NODE_ENV === "production") {
    console.warn(
      "[auth] Şifrə sıfırlama sorğusu yaradıldı, lakin e-poçt provayderi konfiqurasiya edilməyib.",
    );
    return;
  }

  const link = `${env.NEXT_PUBLIC_APP_URL.replace(/\/+$/, "")}/sifre-sifirla?token=${params.token}`;
  const sink = process.env.E2E_RESET_TOKEN_LOG;
  if (sink) {
    try {
      fs.appendFileSync(
        sink,
        `${JSON.stringify({ email: params.email, token: params.token, at: new Date().toISOString() })}\n`,
        "utf8",
      );
    } catch {
      // sink is a best-effort developer aid
    }
  }
  console.info(`[auth:dev] Sıfırlama linki (${params.email}): ${link}`);
}
