import { defineConfig } from "drizzle-kit";

// `db/schema.ts` is the single source of truth for table structure. drizzle-kit
// only GENERATES SQL; applying it is `db:migrate` (Node + pg), never `push`.
export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./migrations",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "postgres://localhost/mcp_gateway",
  },
});
