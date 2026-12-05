// A disposable Postgres cluster for one E2E stack.
//
// Mirrors apps/api/test/global-setup.ts: initdb/pg_ctl from the local Postgres
// install, random port, temp directories, torn down with the stack. It is NOT
// the developer database and it never survives the run, so a spec can freely
// reset data.
//
// Split from boot.ts so the process plumbing stays readable and a future
// switch to a containerized database has exactly one file to change.

import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";

export interface EphemeralPostgres {
  url: string;
  stop: () => void;
}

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

function run(command: string, args: string[], options: { stdio: "ignore" | "pipe" }): void {
  execFileSync(command, args, options);
}

export async function startEphemeralPostgres(): Promise<EphemeralPostgres> {
  const dataDir = mkdtempSync(join(tmpdir(), "mgw-e2e-pg-"));
  const socketDir = mkdtempSync(join(tmpdir(), "mgw-e2e-sock-"));
  const port = await freePort();
  let stopped = false;

  try {
    run("initdb", ["-D", dataDir, "-U", "mgw", "--auth=trust", "--no-instructions"], {
      stdio: "pipe",
    });
  } catch (error) {
    const detail = error as { stderr?: Buffer; message?: string };
    throw new Error(
      `initdb failed — a local PostgreSQL install (initdb/pg_ctl) is required for E2E: ` +
        `${detail.stderr?.toString() ?? detail.message ?? String(error)}`,
    );
  }

  run(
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

  const stop = (): void => {
    if (stopped) return;
    stopped = true;
    try {
      run("pg_ctl", ["-D", dataDir, "-m", "fast", "-w", "stop"], { stdio: "ignore" });
    } catch {
      // A failed start still leaves a cluster; stopping is best effort.
    }
    // Deliberately NOT removing dataDir: a Postgres cluster is ~500 files, and
    // this machine's safe-delete guard blocks recursive deletion of that many.
    // It lives under os.tmpdir(), so the OS reclaims it; the next boot always
    // starts a new cluster. The socket dir is empty, so removing it is free.
    rmSync(socketDir, { recursive: true, force: true });
  };

  return { url: `postgres://mgw@127.0.0.1:${port}/postgres`, stop };
}
