(process.env as Record<string, string | undefined>).NODE_ENV = "test";
process.env.SESSION_SECRET ??= "vitest-session-secret-minimum-32-chars-ok";
process.env.ALLOW_DEMO_BILLING ??= "false";

// Keep unit/integration tests hermetic even when live Vision keys are configured in .env
delete process.env.VISION_PROVIDER;
delete process.env.VISION_API_KEY;
delete process.env.GEMINI_API_KEY;
delete process.env.OPENAI_API_KEY;
delete process.env.GEMINI_MODEL;
delete process.env.OPENAI_MODEL;
