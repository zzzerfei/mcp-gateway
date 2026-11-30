// Repository layer — test support only. Layer rules: see backend-architecture.md.
//
// Kept in the repository layer rather than inlined into the route because
// database access belongs here even when the caller is a test: the moment a
// route queries directly, the "only repositories touch the database" rule has
// an exception, and exceptions are how layering erodes.

import { is, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { SQLiteTable } from "drizzle-orm/sqlite-core";
import * as schema from "../db/schema.ts";

/**
 * Every table declared in db/schema.ts, discovered rather than listed.
 *
 * A hand-kept list goes stale the first time someone adds a table and forgets
 * this file: the new table survives every reset, its rows pile up across E2E
 * specs, and the suite starts failing only when run as a whole. Reading the
 * schema module means a new table is covered the moment it exists.
 */
const tables = Object.values(schema as Record<string, unknown>).filter((v): v is SQLiteTable =>
  is(v, SQLiteTable),
);

/**
 * Empty every table in one batch (one transaction on D1).
 *
 * Reverse declaration order, so a child table declared after its parent is
 * emptied first. `defer_foreign_keys` covers the rest: with real foreign keys
 * in any order, constraints are checked only when the batch commits — by which
 * point every table is empty.
 */
export async function truncateAll(db: D1Database): Promise<void> {
  const client = drizzle(db);
  await client.batch([
    client.run(sql`PRAGMA defer_foreign_keys = on`),
    ...[...tables].reverse().map((table) => client.delete(table)),
  ]);
}
