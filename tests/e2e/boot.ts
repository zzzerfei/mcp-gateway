// Boots the full local stack, the way production is shaped.
//
//   pnpm e2e:boot          — bring a throwaway stack up and leave it running
//                            (⑤a e2e:bot: an agent drives it with chrome-devtools)
//   pnpm e2e:regression    — bring it up, run the Playwright suite (⑤b), tear it down
//
// What comes up:
//   1. `wrangler dev` — the real Worker, real D1 (file-backed), real migrations
//   2. `vite` — serves the SPA and proxies /api to the Worker
//
// The D1 is THROWAWAY: each stack gets a fresh temp dir via --persist-to,
// deleted on teardown (see ephemeral-state.ts). It never touches the checkout's
// apps/api/.wrangler, which is what `pnpm dev:api` uses.
//
// Why a real stack rather than a mocked one: this is the only layer that
// exercises the 对接层. Story tests cover components with mock props and API
// tests cover endpoints with no browser, so the wiring between them — query
// hooks, cache invalidation, loading states, a real fetch crossing a real
// origin — is untested anywhere else.
//
// Ports derive from E2E_SLOT so several worktrees can run a stack at once;
// same slot twice collides, different slots never touch. Port taken → pick
// another slot; never kill the process holding it (testing.md explains why).

import { type ChildProcess, spawn } from "node:child_process";
import { createServer } from "node:net";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { assertThrowawayState, makeEphemeralState } from "./ephemeral-state.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, "..", "..");
const API_DIR = join(REPO, "apps", "api");
const WEB_DIR = join(REPO, "apps", "web");

/**
 * Slot 0 is the default. A malformed value throws rather than falling back —
 * silently landing on slot 0 is the exact collision the slot exists to prevent,
 * and it would look like a clean boot while two stacks fought over one D1.
 */
function resolveSlot(raw: string | undefined): number {
  if (raw === undefined || raw === "") return 0;
  const slot = Number(raw);
  if (!Number.isInteger(slot) || slot < 0 || slot > 99) {
    throw new Error(`E2E_SLOT must be an integer in 0..99, got ${JSON.stringify(raw)}`);
  }
  return slot;
}

const SLOT = resolveSlot(process.env.E2E_SLOT);
export const WORKER_PORT = 8830 + SLOT * 10;
// The tester only ever opens this port: Vite proxies /api onward, so the browser
// sees one origin exactly as it does in production.
export const VITE_PORT = 6173 + SLOT * 10;
export const BASE_URL = `http://127.0.0.1:${VITE_PORT}`;

function log(...args: unknown[]): void {
  console.log(`[e2e#${SLOT}]`, ...args);
}

/**
 * Fail fast if a port is taken. Without this, wrangler and vite die seconds
 * apart with unrelated errors and the real cause (a stack already running) is
 * buried.
 */
async function assertPortFree(port: number, label: string): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const srv = createServer();
    srv.once("error", (err: NodeJS.ErrnoException) => {
      reject(
        new Error(
          err.code === "EADDRINUSE"
            ? `${label} port ${port} is already in use. Another stack on slot ${SLOT}? ` +
                `Pick a free slot with E2E_SLOT=<n> — do not kill the process holding it.`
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

export interface Stack {
  baseUrl: string;
  workerUrl: string;
  stop: () => Promise<void>;
}

function run(cmd: string, args: string[], cwd: string, name: string): ChildProcess {
  const child = spawn(cmd, args, {
    cwd,
    // Inherited stdio so wrangler/vite errors land in the same scrollback. With
    // several slots running these interleave, hence the labelled log() above.
    stdio: ["ignore", "inherit", "inherit"],
    env: {
      ...process.env,
      // Vite's proxy target follows this, so a slotted stack proxies to ITS
      // Worker rather than the default 8787 (see apps/web/vite.config.ts).
      E2E_WORKER_PORT: String(WORKER_PORT),
    },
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
function runToEnd(cmd: string, args: string[], cwd: string, name: string): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    const child = run(cmd, args, cwd, name);
    child.on("exit", (code) =>
      code === 0 ? resolve() : reject(new Error(`${name} failed with code ${code}`)),
    );
  });
}

/**
 * Bring the stack up. Applies migrations first: the Worker will happily start
 * against a database with no tables and then fail every request with a
 * confusing SQL error.
 */
export async function bootStack(): Promise<Stack> {
  await assertPortFree(WORKER_PORT, "worker");
  await assertPortFree(VITE_PORT, "vite");

  const state = makeEphemeralState(SLOT);
  assertThrowawayState(state.path, API_DIR);
  log(`throwaway state at ${state.path}`);

  const children: ChildProcess[] = [];
  const stop = async (): Promise<void> => {
    for (const child of children) child.kill("SIGTERM");
    // Give them a moment to release ports (and file handles on the state dir)
    // before deleting it and before a subsequent boot checks the ports.
    await new Promise((r) => setTimeout(r, 500));
    state.drop();
  };

  try {
    log("applying D1 migrations…");
    // `DB` is the binding name, so no database name is hardcoded here.
    await runToEnd(
      "pnpm",
      ["exec", "wrangler", "d1", "migrations", "apply", "DB", "--local", ...state.persistArgs],
      API_DIR,
      "migrate",
    );

    log(`starting worker on :${WORKER_PORT}…`);
    children.push(
      run(
        "pnpm",
        [
          "exec",
          "wrangler",
          "dev",
          "--port",
          String(WORKER_PORT),
          "--ip",
          "127.0.0.1",
          ...state.persistArgs,
        ],
        API_DIR,
        "worker",
      ),
    );

    log(`starting vite on :${VITE_PORT}…`);
    children.push(
      run(
        "pnpm",
        [
          "exec",
          "vite",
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
      ),
    );

    const workerUrl = `http://127.0.0.1:${WORKER_PORT}`;

    // The Worker must be ready before Vite's proxy is useful, so check it first.
    // /api/health is skeleton (it survives instantiation) and also proves D1 is
    // reachable, which a business endpoint would only imply.
    await waitForHttp(`${workerUrl}/api/health`, "worker");
    await waitForHttp(BASE_URL, "vite");

    return { baseUrl: BASE_URL, workerUrl, stop };
  } catch (err) {
    // A half-booted stack must not keep its ports or its temp dir.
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
  log("");
  log("Ctrl-C to stop (the throwaway database is deleted with it).");

  const shutdown = () => {
    void stack.stop().then(() => process.exit(0));
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}
