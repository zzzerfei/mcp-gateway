import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import pg from "pg";
import { runMigrations } from "../src/db/migrate.ts";
import { seed } from "../src/seed.ts";

const { Client } = pg;

// A disposable cluster per `vitest run`: never the developer database, never a
// shared one. The Docker daemon is not required — initdb/pg_ctl from the local
// Postgres install give the same isolation with fewer moving parts.
let dataDir = "";
let socketDir = "";
const urlFile = join(import.meta.dirname, ".pg-url");

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      server.close(() => resolve(port));
    });
  });
}

export async function setup(): Promise<void> {
  dataDir = mkdtempSync(join(tmpdir(), "mgw-test-pg-"));
  socketDir = mkdtempSync(join(tmpdir(), "mgw-test-sock-"));
  const port = await freePort();

  try {
    execFileSync("initdb", ["-D", dataDir, "-U", "mgw", "--auth=trust", "--no-instructions"], {
      stdio: "pipe",
    });
  } catch (error) {
    const detail = error as { stderr?: Buffer };
    throw new Error(`initdb failed: ${detail.stderr?.toString() ?? String(error)}`);
  }
  execFileSync(
    "pg_ctl",
    [
      "-D",
      dataDir,
      "-l",
      join(dataDir, "postgres.log"),
      "-o",
      `-p ${port} -k ${socketDir} -c listen_addresses=127.0.0.1 -c fsync=off`,
      "-w",
      "start",
    ],
    { stdio: "ignore" },
  );

  const admin = new Client({ host: "127.0.0.1", port, user: "mgw", database: "postgres" });
  await admin.connect();
  await admin.query("CREATE DATABASE mgw_test");
  await admin.end();

  const url = `postgres://mgw@127.0.0.1:${port}/mgw_test`;
  process.env.DATABASE_URL = url;
  process.env.JWT_SECRET = "test-jwt-secret";
  process.env.ENCRYPTION_SECRET = "test-encryption-secret";
  process.env.EMAIL_CODE_TEST_MODE = "1";
  writeFileSync(urlFile, url);
  await runMigrations(url);
  // Seed once for the whole run: calling it from individual test files races
  // (delete+insert of role_rules interleaves across workers).
  await seed(url);
}

export async function teardown(): Promise<void> {
  if (dataDir) {
    try {
      execFileSync("pg_ctl", ["-D", dataDir, "-m", "fast", "-w", "stop"], { stdio: "ignore" });
    } catch {
      // A failed start still leaves a directory worth removing.
    }
    rmSync(dataDir, { recursive: true, force: true });
  }
  if (socketDir) rmSync(socketDir, { recursive: true, force: true });
  try {
    unlinkSync(urlFile);
  } catch {
    // Already removed.
  }
}
