// Throwaway wrangler state for one booted stack — see makeEphemeralState.
//
// Split out of boot.ts so the guard below is one small, readable unit; it is
// part of the same boot sequence, not a separate concern.

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative, resolve } from "node:path";

export interface EphemeralState {
  /**
   * Args for every wrangler invocation that touches local storage.
   *
   * BOTH the migration and `wrangler dev` must carry them. If only one does,
   * migrations land in one database while the Worker opens another — which
   * presents as a perfectly healthy boot onto empty tables.
   */
  readonly persistArgs: readonly string[];
  /** Where it lives, for logging. */
  readonly path: string;
  /** Delete it. Idempotent, and safe to call after a failed boot. */
  drop(): void;
}

/**
 * Give a stack its own wrangler state directory.
 *
 * Local state is per-DIRECTORY, not per-slot: without --persist-to, every
 * stack booted from one checkout shares apps/api/.wrangler — one D1 — with
 * each other and with `pnpm dev:api`. Two slots would see each other's rows,
 * and a spec's POST /api/test/reset would truncate the database you are
 * developing against.
 *
 * Placed under the OS temp dir rather than inside the repo, so an interrupted
 * teardown leaves nothing for `git status` to report and the OS reclaims it
 * eventually anyway.
 */
export function makeEphemeralState(slot: number): EphemeralState {
  const path = mkdtempSync(join(tmpdir(), `app-e2e-state-${slot}-`));
  let dropped = false;

  return {
    path,
    persistArgs: ["--persist-to", path],
    drop: () => {
      // Guarded because stop() can run after a failed boot already cleaned up,
      // and `force` because a teardown that throws over its own tidying would
      // mask the failure that triggered it.
      if (dropped) return;
      dropped = true;
      rmSync(path, { recursive: true, force: true });
    },
  };
}

/**
 * Refuse a stack whose state would land on the checkout's own apps/api/.wrangler.
 *
 * Every E2E spec resets the database (POST /api/test/reset truncates every
 * table), so a stack pointed at the checkout's state would empty the data
 * `pnpm dev:api` uses. Checked against the resolved path, so a future option
 * that lets callers choose the state dir cannot slip past it.
 */
export function assertThrowawayState(statePath: string, apiDir: string): void {
  const own = resolve(apiDir, ".wrangler");
  const rel = relative(own, resolve(statePath));
  if (rel === "" || !rel.startsWith("..")) {
    throw new Error(
      `bootStack: refusing to use ${statePath} — it is the checkout's own wrangler state, ` +
        "and E2E specs truncate every table. Use a throwaway directory.",
    );
  }
}
