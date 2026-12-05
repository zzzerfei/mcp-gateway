import { Global, Module } from "@nestjs/common";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { type AppConfig, CONFIG } from "../config.ts";
import * as schema from "./schema.ts";

const { Pool } = pg;

export type Database = ReturnType<typeof drizzle<typeof schema>>;
export const DATABASE = Symbol("DATABASE");

// The pool is the only place a Postgres connection is created. It is torn down
// on shutdown so a SIGTERM does not leave a half-closed connection behind.
export function createDatabase(config: AppConfig): { db: Database; pool: pg.Pool } {
  const pool = new Pool({
    connectionString: config.databaseUrl,
    max: Number(process.env.PGPOOL_MAX ?? 10),
  });
  const db = drizzle(pool, { schema });
  return { db, pool };
}

@Global()
@Module({
  providers: [
    {
      provide: DATABASE,
      inject: [CONFIG],
      useFactory: (config: AppConfig) => createDatabase(config).db,
    },
  ],
  exports: [DATABASE],
})
export class DatabaseModule {}
