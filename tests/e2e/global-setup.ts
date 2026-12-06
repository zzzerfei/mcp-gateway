// Playwright globalSetup: bring the stack up before the suite, take it down after.
//
// Returning the teardown function is Playwright's contract for "clean up when
// the run finishes" — including when it fails, which is what keeps a failed run
// from leaving Postgres, the API and Vite holding their ports.

import { bootStack } from "./boot.ts";

export default async function globalSetup() {
  // Every spec works against a fresh seed. The stack always boots on throwaway
  // state (a temp Postgres cluster), never the checkout's dev database.
  const stack = await bootStack();
  console.log(`[e2e] stack ready at ${stack.baseUrl}`);

  return async () => {
    console.log("[e2e] stopping stack…");
    await stack.stop();
  };
}
