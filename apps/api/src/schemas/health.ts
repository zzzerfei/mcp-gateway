// Schemas layer — the health probe's contract. See todo.ts for layer rules.
//
// Kept in its own file because it is skeleton, not sample code: it survives
// INSTANTIATE.md's deletion of the Todo schemas, and every project's uptime
// probe points at it (project-guide/operations.md).

import { z } from "@hono/zod-openapi";

export const HealthSchema = z
  .object({
    ok: z.boolean().openapi({ example: true }),
    // An enum rather than a boolean so a later dependency (a queue, R2) can add
    // its own field without changing what `db` means.
    db: z.enum(["ok", "error"]).openapi({ example: "ok" }),
  })
  .openapi("Health");

export type Health = z.infer<typeof HealthSchema>;
