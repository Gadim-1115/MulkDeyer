import "server-only";
import { z } from "zod";

const isBuildPhase = () => process.env.NEXT_PHASE === "phase-production-build";

const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.string().min(1).default("file:./data/mulkdeyer.db"),
  STORAGE_DIR: z.string().min(1).default("./storage/uploads"),
  SESSION_SECRET: z.string().optional(),
  ADMIN_SEED_EMAIL: z.string().optional(),
  ADMIN_SEED_PASSWORD: z.string().optional(),
  PAYMENT_WEBHOOK_SECRET: z.string().optional(),
  ALLOW_DEMO_BILLING: z.string().optional(),
  NEXT_PUBLIC_APP_NAME: z.string().default("MülkDəyər"),
  NEXT_PUBLIC_APP_URL: z.string().default("http://localhost:3000"),
  VISION_PROVIDER: z.string().optional(),
  VISION_API_KEY: z.string().optional(),
  GEMINI_MODEL: z.string().optional(),
  OPENAI_MODEL: z.string().optional(),
  OPENAI_API_KEY: z.string().optional(),
  GEMINI_API_KEY: z.string().optional(),
});

export interface AppEnv {
  NODE_ENV: "development" | "test" | "production";
  DATABASE_URL: string;
  STORAGE_DIR: string;
  SESSION_SECRET: string;
  ADMIN_SEED_EMAIL?: string;
  ADMIN_SEED_PASSWORD?: string;
  PAYMENT_WEBHOOK_SECRET?: string;
  ALLOW_DEMO_BILLING: boolean;
  NEXT_PUBLIC_APP_NAME: string;
  NEXT_PUBLIC_APP_URL: string;
  VISION_PROVIDER?: string;
  VISION_API_KEY?: string;
  GEMINI_MODEL?: string;
  OPENAI_MODEL?: string;
  OPENAI_API_KEY?: string;
  GEMINI_API_KEY?: string;
}

const DEV_FALLBACK_SESSION_SECRET = "mulkdeyer-dev-only-session-secret-not-for-prod-32chars";

export function getEnv(): AppEnv {
  const parsed = EnvSchema.safeParse(process.env);
  if (!parsed.success) {
    throw new Error(`Invalid environment configuration: ${parsed.error.message}`);
  }

  const raw = parsed.data;
  const prod = raw.NODE_ENV === "production";
  const building = isBuildPhase();

  let sessionSecret = raw.SESSION_SECRET?.trim() ?? "";
  if (prod && !building) {
    if (sessionSecret.length < 32) {
      throw new Error("SESSION_SECRET must be at least 32 characters in production.");
    }
  } else if (!sessionSecret) {
    sessionSecret = DEV_FALLBACK_SESSION_SECRET;
  }

  return {
    NODE_ENV: raw.NODE_ENV,
    DATABASE_URL: raw.DATABASE_URL,
    STORAGE_DIR: raw.STORAGE_DIR,
    SESSION_SECRET: sessionSecret,
    ADMIN_SEED_EMAIL: raw.ADMIN_SEED_EMAIL?.trim() || undefined,
    ADMIN_SEED_PASSWORD: raw.ADMIN_SEED_PASSWORD || undefined,
    PAYMENT_WEBHOOK_SECRET: raw.PAYMENT_WEBHOOK_SECRET?.trim() || undefined,
    ALLOW_DEMO_BILLING: !prod && raw.ALLOW_DEMO_BILLING === "true",
    NEXT_PUBLIC_APP_NAME: raw.NEXT_PUBLIC_APP_NAME,
    NEXT_PUBLIC_APP_URL: raw.NEXT_PUBLIC_APP_URL,
    VISION_PROVIDER: raw.VISION_PROVIDER?.trim() || undefined,
    VISION_API_KEY: raw.VISION_API_KEY?.trim() || undefined,
    GEMINI_MODEL: raw.GEMINI_MODEL?.trim() || undefined,
    OPENAI_MODEL: raw.OPENAI_MODEL?.trim() || undefined,
    OPENAI_API_KEY: raw.OPENAI_API_KEY?.trim() || undefined,
    GEMINI_API_KEY: raw.GEMINI_API_KEY?.trim() || undefined,
  };
}

export function isProduction(): boolean {
  return process.env.NODE_ENV === "production";
}

export function isPostgresDatabaseUrl(url = getEnv().DATABASE_URL): boolean {
  return url.startsWith("postgres://") || url.startsWith("postgresql://");
}
