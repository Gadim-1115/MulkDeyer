import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ensureBootstrapped, resetDbConnectionForTests } from "@/lib/db";
import { resetSeedStateForTests } from "@/lib/db/seed";

export interface IsolatedTestContext {
  dbFilePath: string;
  storageDir: string;
  cleanup: () => Promise<void>;
}

export async function createIsolatedTestEnv(): Promise<IsolatedTestContext> {
  await resetDbConnectionForTests();
  resetSeedStateForTests();

  const id = crypto.randomUUID();
  const dbFilePath = path.join(os.tmpdir(), `mulkdeyer-test-${id}.db`);
  const storageDir = path.join(os.tmpdir(), `mulkdeyer-storage-${id}`);

  fs.mkdirSync(storageDir, { recursive: true });
  process.env.DATABASE_URL = `file:${dbFilePath}`;
  process.env.STORAGE_DIR = storageDir;

  await ensureBootstrapped();

  return {
    dbFilePath,
    storageDir,
    cleanup: async () => {
      await resetDbConnectionForTests();
      resetSeedStateForTests();
      for (const suffix of ["", "-wal", "-shm", "-journal"]) {
        const candidate = `${dbFilePath}${suffix}`;
        try {
          if (fs.existsSync(candidate)) {
            fs.unlinkSync(candidate);
          }
        } catch {
          // ignore cleanup lock on Windows
        }
      }
      try {
        fs.rmSync(storageDir, { recursive: true, force: true });
      } catch {
        // ignore cleanup error
      }
    },
  };
}
