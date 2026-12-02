import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { getDb, getDbDriver, pingDb } from "@/lib/db";
import { getEnv } from "@/lib/env";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

async function checkStorageWritable(storageDir: string): Promise<boolean> {
  const resolved = path.isAbsolute(storageDir)
    ? storageDir
    : path.resolve(/*turbopackIgnore: true*/ process.cwd(), storageDir);
  const probeFile = path.join(resolved, `.health-${crypto.randomUUID()}`);

  try {
    await fs.mkdir(resolved, { recursive: true });
    await fs.writeFile(probeFile, "ok", "utf8");
    await fs.unlink(probeFile);
    return true;
  } catch {
    return false;
  }
}

export async function GET(): Promise<NextResponse> {
  const timestamp = new Date().toISOString();
  let dbConnected = false;
  let driver: "sqlite" | "postgres" = "sqlite";

  try {
    await getDb();
    driver = getDbDriver();
    dbConnected = await pingDb();
  } catch {
    dbConnected = false;
  }

  let storageWritable = false;
  try {
    const env = getEnv();
    storageWritable = await checkStorageWritable(env.STORAGE_DIR);
  } catch {
    storageWritable = false;
  }

  const healthy = dbConnected && storageWritable;

  return NextResponse.json(
    {
      status: healthy ? "ok" : "error",
      db: dbConnected ? "connected" : "disconnected",
      driver,
      storage: storageWritable ? "writable" : "unwritable",
      timestamp,
    },
    { status: healthy ? 200 : 503 },
  );
}
