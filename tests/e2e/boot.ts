// Boots the full local stack, the way production is shaped.
//
//   pnpm e2e:boot          — bring a throwaway stack up and leave it running
//                            (⑤a e2e:bot: an agent drives it with chrome-devtools)
//   pnpm e2e:regression    — bring it up, run the Playwright suite (⑤b), tear it down
//
// What comes up:
//   1. a disposable Postgres cluster (temp dir, random port, deleted on teardown)
//   2. migrations + seed against that cluster (bootstrap owner + demo keys)
//   3. the NestJS API on WORKER_PORT
//   4. a mock HTTP MCP upstream on MOCK_PORT (so a seed upstream can answer calls)
//   5. Vite on VITE_PORT, proxying /api to the API
//
// Why a real stack rather than a mocked one: this is the only layer that
// exercises the 对接层. Story tests cover components with mock props and API
// tests cover endpoints with no browser, so the wiring between them — query
// hooks, cache invalidation, loading states, a real fetch crossing a real
// origin — is untested anywhere else.
//
// Ports live in ports.ts and are overridable via E2E_SLOT / E2E_WORKER_PORT /
// E2E_VITE_PORT / E2E_MOCK_PORT. Port taken → pick another slot; never kill the
// process holding it (testing.md explains why).

import { type ChildProcess, spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createConnection, createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { startStrictUpstream, type StrictUpstream } from "../../apps/api/test/strict-upstream.ts";
import { E2E_OWNER } from "./accounts.ts";
import {
  BASE_URL,
  MOCK_PORT,
  SLOT,
  STRICT_PORT,
  VITE_PORT,
  WORKER_PORT,
  WORKER_URL,
} from "./ports.ts";
import { type EphemeralPostgres, startEphemeralPostgres } from "./postgres.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, "..", "..");
const API_DIR = join(REPO, "apps", "api");
const WEB_DIR = join(REPO, "apps", "web");

const TEST_JWT_SECRET = "e2e-jwt-secret";
const TEST_ENCRYPTION_SECRET = "e2e-encryption-secret";

function log(...args: unknown[]): void {
  console.log(`[e2e#${SLOT}]`, ...args);
}

/**
 * Fail fast if a port is taken. Without this, the processes die seconds apart
 * with unrelated errors and the real cause (a stack already running) is buried.
 */
async function assertPortFree(port: number, label: string): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const srv = createServer();
    srv.once("error", (err: NodeJS.ErrnoException) => {
      reject(
        new Error(
          err.code === "EADDRINUSE"
            ? `${label} port ${port} is already in use. Another stack on slot ${SLOT}? ` +
                `Pick a free slot with E2E_SLOT=<n> (or override E2E_${label.toUpperCase()}_PORT) — ` +
                "do not kill the process holding it."
            : `${label} port ${port} check failed: ${err.message}`,
        ),
      );
    });
    srv.once("listening", () => srv.close(() => resolve()));
    srv.listen(port, "127.0.0.1");
  });
}

/** Poll until `url` answers, or throw. Cheaper and more honest than a sleep. */
async function waitForHttp(url: string, label: string, timeoutMs = 90_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.status < 500) return;
    } catch {
      // Not up yet — keep polling.
    }
    await new Promise((r) => setTimeout(r, 300));
  }

  throw new Error(`${label} did not become ready within ${timeoutMs}ms at ${url}`);
}

/** Poll a TCP port, e.g. the mock MCP upstream which has no health route. */
async function waitForPort(port: number, label: string, timeoutMs = 30_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    const connected = await new Promise<boolean>((resolve) => {
      const socket = createConnection({ host: "127.0.0.1", port });
      socket.once("connect", () => {
        socket.destroy();
        resolve(true);
      });
      socket.once("error", () => resolve(false));
    });
    if (connected) return;
    await new Promise((r) => setTimeout(r, 200));
  }

  throw new Error(`${label} did not open port ${port} within ${timeoutMs}ms`);
}

export interface Stack {
  baseUrl: string;
  workerUrl: string;
  /**
   * Authenticated MCP upstream for the e2e:bot cases. It requires
   * `Authorization: Bearer e2e-token` and exposes two tools; it lives only in
   * the throwaway test stack, never in the production compose file.
   */
  strictUpstreamUrl: string;
  stop: () => Promise<void>;
}

export const STRICT_UPSTREAM_TOKEN = "e2e-token";

function run(
  cmd: string,
  args: string[],
  cwd: string,
  name: string,
  env: NodeJS.ProcessEnv,
): ChildProcess {
  const child = spawn(cmd, args, {
    cwd,
    // Inherited stdio so boot errors land in the same scrollback as the test
    // output. With several slots running these interleave, hence the label.
    stdio: ["ignore", "inherit", "inherit"],
    env: { ...process.env, ...env },
  });

  child.on("exit", (code, signal) => {
    // Only surprising exits are worth reporting; SIGTERM is our own teardown.
    if (signal !== "SIGTERM" && code !== 0 && code !== null) {
      log(`${name} exited unexpectedly with code ${code}`);
    }
  });

  return child;
}

/** Run a one-shot command to completion, rejecting on a non-zero exit. */
function runToEnd(
  cmd: string,
  args: string[],
  cwd: string,
  name: string,
  env: NodeJS.ProcessEnv,
): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    const child = run(cmd, args, cwd, name, env);
    child.on("exit", (code) =>
      code === 0 ? resolve() : reject(new Error(`${name} failed with code ${code}`)),
    );
  });
}

/**
 * Bring the stack up. Migrations go first: the API will happily start against
 * a database with no tables and then fail every request with a confusing SQL
 * error.
 */
export async function bootStack(): Promise<Stack> {
  await assertPortFree(WORKER_PORT, "worker");
  await assertPortFree(VITE_PORT, "vite");
  await assertPortFree(MOCK_PORT, "mock");
  await assertPortFree(STRICT_PORT, "strict");

  const children: ChildProcess[] = [];
  let postgres: EphemeralPostgres | undefined;
  let strict: StrictUpstream | undefined;
  // Manual backups write real pg_dump archives. They must never land in the
  // checkout (and .gitignore is not ours to edit); the temp dir lives with the
  // throwaway database.
  const backupDir = mkdtempSync(join(tmpdir(), `mgw-backups-${SLOT}-`));

  const stop = async (): Promise<void> => {
    await strict?.close();
    for (const child of children) child.kill("SIGTERM");
    // Give them a moment to release ports (and the database connection) before
    // stopping Postgres and before a subsequent boot checks the ports.
    await new Promise((r) => setTimeout(r, 500));
    postgres?.stop();
    try {
      rmSync(backupDir, { recursive: true, force: true });
    } catch {
      // A still-running pg_dump can hold the file on some platforms; the OS
      // reclaims the temp directory.
    }
  };

  try {
    log("starting throwaway Postgres…");
    postgres = await startEphemeralPostgres();
    const databaseUrl = postgres.url;

    log("applying migrations…");
    await runToEnd("pnpm", ["exec", "tsx", "src/db/migrate.ts"], API_DIR, "migrate", {
      DATABASE_URL: databaseUrl,
    });

    log("seeding…");
    await runToEnd("pnpm", ["exec", "tsx", "src/seed.ts"], API_DIR, "seed", {
      DATABASE_URL: databaseUrl,
      EMAIL_CODE_TEST_MODE: "1",
      // BOT-1 needs the public read-only demo account; the throwaway E2E
      // database is the one place it is safe to seed by default.
      DEMO_MODE: "1",
      // Seed's upstream rows must point at THIS stack's mock server, not the
      // default 8788 which another slot may own.
      MOCK_UPSTREAM_ORIGIN: `http://127.0.0.1:${MOCK_PORT}`,
    });

    // The write-path regression specs need an owner whose credentials do not
    // change mid-suite. This account exists only in the throwaway E2E database.
    log("creating E2E owner fixture…");
    await runToEnd("pnpm", ["exec", "tsx", "scripts/e2e-owner.ts"], API_DIR, "e2e-owner", {
      DATABASE_URL: databaseUrl,
      E2E_OWNER_EMAIL: E2E_OWNER.email,
      E2E_OWNER_PASSWORD: E2E_OWNER.password,
    });

    log(`starting mock MCP upstream on :${MOCK_PORT}…`);
    children.push(
      run("pnpm", ["exec", "tsx", "scripts/mock-mcp-server.ts"], API_DIR, "mock", {
        MOCK_PORT: String(MOCK_PORT),
      }),
    );
    await waitForPort(MOCK_PORT, "mock upstream");

    // The e2e:bot cases register this upstream from the console, so it must be
    // authenticated and expose a stable two-tool catalogue.
    log(`starting strict MCP upstream on :${STRICT_PORT}…`);
    strict = await startStrictUpstream({
      port: STRICT_PORT,
      token: STRICT_UPSTREAM_TOKEN,
      tools: [
        { name: "echo", description: "echo text", inputSchema: { type: "object" } },
        { name: "sum", description: "add two numbers", inputSchema: { type: "object" } },
      ],
    });
    await waitForPort(STRICT_PORT, "strict upstream");

    // The API must run from a real tsc build: NestJS resolves constructor
    // dependencies from decorator metadata, and tsx/esbuild does not emit it.
    // The package build also builds @app/shared, which the API imports at
    // runtime; the e2e stack must exercise the same resolution as the image.
    log("building API…");
    await runToEnd("pnpm", ["--filter", "@app/api", "build"], API_DIR, "build", {});

    log(`starting API on :${WORKER_PORT}…`);
    children.push(
      run("node", ["dist/main.js"], API_DIR, "api", {
        DATABASE_URL: databaseUrl,
        PORT: String(WORKER_PORT),
        JWT_SECRET: TEST_JWT_SECRET,
        ENCRYPTION_SECRET: TEST_ENCRYPTION_SECRET,
        EMAIL_CODE_TEST_MODE: "1",
        DEMO_MODE: "1",
        PUBLIC_ORIGIN: BASE_URL,
        ALLOWED_ORIGINS: BASE_URL,
        BACKUP_DIR: backupDir,
      }),
    );

    // E2E serves a production build through `vite preview` rather than the dev
    // server: the dev dependency optimizer deletes a 500+ file temp dir, which
    // a local safe-delete guard blocks. See apps/web/vite.config.ts.
    log("building web…");
    await runToEnd("pnpm", ["exec", "vite", "build"], WEB_DIR, "web-build", {
      E2E_BUILD: "1",
    });

    log(`starting vite preview on :${VITE_PORT}…`);
    children.push(
      run(
        "pnpm",
        [
          "exec",
          "vite",
          "preview",
          "--port",
          String(VITE_PORT),
          "--strictPort",
          // Bind explicitly: Vite's default host resolves to localhost, which on
          // some machines is IPv6 ::1, and the readiness poll below (plus
          // Playwright's baseURL) uses 127.0.0.1. Without this the servers are up
          // but every 127.0.0.1 request is refused, so boot hangs.
          "--host",
          "127.0.0.1",
        ],
        WEB_DIR,
        "vite",
        // Vite's proxy target follows this, so a slotted stack proxies to ITS
        // API rather than the default 8787 (see apps/web/vite.config.ts).
        { E2E_WORKER_PORT: String(WORKER_PORT) },
      ),
    );

    // The API must be ready before Vite's proxy is useful; /api/health also
    // proves Postgres is reachable, which a business endpoint would only imply.
    await waitForHttp(`${WORKER_URL}/api/health`, "api");
    await waitForHttp(BASE_URL, "vite");

    return {
      baseUrl: BASE_URL,
      workerUrl: WORKER_URL,
      strictUpstreamUrl: strict.url,
      stop,
    };
  } catch (err) {
    // A half-booted stack must not keep its ports, its database or its temp dirs.
    await stop();
    throw err;
  }
}

// Run directly (`pnpm e2e:boot`): boot and stay up for manual or agent-driven
// exploration with chrome-devtools.
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const stack = await bootStack();

  log("");
  log(`READY  ${stack.baseUrl}`);
  log(`  API docs   ${stack.workerUrl}/docs`);
  log(`  OpenAPI    ${stack.workerUrl}/openapi.json`);
  log(`  Health     ${stack.workerUrl}/api/health`);
  log(`  STRICT_UPSTREAM_URL ${stack.strictUpstreamUrl}`);
  log(`  (requires Authorization: Bearer ${STRICT_UPSTREAM_TOKEN})`);
  log("");
  log("Ctrl-C to stop (the throwaway database is stopped; its temp dir is left for the OS).");

  const shutdown = () => {
    void stack.stop().then(() => process.exit(0));
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}
