import { defineConfig } from "drizzle-kit";

// Generates SQL migrations into migrations/ from src/db/schema.ts.
//
//   pnpm --filter @app/api db:generate    schema.ts -> a new migrations/*.sql
//   pnpm --filter @app/api db:migrate:local
//
// dialect "sqlite" with driver "d1-http" is the D1 combination; the generated
// SQL is applied by wrangler (which owns the migrations bookkeeping), not by
// drizzle-kit push — so wrangler stays the single applier and the E2E/test
// paths that already read migrations/ keep working unchanged.
export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./migrations",
  dialect: "sqlite",
});
