// Repository layer — the health probe's database ping. Layer rules: see backend-architecture.md.
// for layer rules.
//
// A trivial query still lives here rather than in the route or the service:
// "only repositories touch the database" has no exceptions, because exceptions
// are how layering erodes.

import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";

/** Resolves when D1 answers a query; rejects with D1's own error otherwise. */
export async function pingDatabase(db: D1Database): Promise<void> {
  await drizzle(db).run(sql`select 1`);
}
