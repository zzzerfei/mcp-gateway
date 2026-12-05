import { resolve } from "node:path";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";

const { Pool } = pg;

// drizzle-kit only GENERATES SQL. Applying it is this function (or the db:migrate
// script), so migrations are always applied by the same code path in dev, tests
// and production. It is idempotent: drizzle tracks applied files in a table.
export async function runMigrations(databaseUrl: string): Promise<void> {
  const pool = new Pool({ connectionString: databaseUrl, max: 1 });
  try {
    await migrate(drizzle(pool), {
      migrationsFolder: resolve(import.meta.dirname, "../../migrations"),
    });
  } finally {
    await pool.end();
  }
}
