// Playwright globalSetup: bring the stack up before the suite, take it down after.
//
// Returning the teardown function is Playwright's contract for "clean up when
// the run finishes" — including when it fails, which is what keeps a failed run
// from leaving wrangler and vite holding their ports.

import { bootStack } from "./boot.ts";

export default async function globalSetup() {
  // Every spec starts with POST /api/test/reset, so the stack MUST be on
  // throwaway state — bootStack always is, and refuses the checkout's own
  // apps/api/.wrangler (ephemeral-state.ts).
  const stack = await bootStack();
  console.log(`[e2e] stack ready at ${stack.baseUrl}`);

  return async () => {
    console.log("[e2e] stopping stack…");
    await stack.stop();
  };
}
