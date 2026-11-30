// Service layer — what "healthy" means. See todo-service.ts for layer rules.
//
// The rule: the Worker is healthy when its database answers. A failed ping is
// an ordinary outcome of this check, not an exception, so it is returned as
// data and the route maps it onto 503.

import * as repo from "../repositories/health-repository.ts";
import type { Health } from "../schemas/health.ts";

export async function checkHealth(db: D1Database): Promise<Health> {
  try {
    await repo.pingDatabase(db);
    return { ok: true, db: "ok" };
  } catch (err) {
    // One JSON object per line: Workers Logs indexes its fields, so this is
    // filterable by `event` in the dashboard (project-guide/operations.md).
    console.error(
      JSON.stringify({
        event: "health.db_error",
        message: err instanceof Error ? err.message : String(err),
      }),
    );
    return { ok: false, db: "error" };
  }
}
