// Test-only fixture for `pnpm e2e:regression`.
//
// The main-flow specs write (issue/revoke keys, override tools, trigger a
// backup), and those are owner capabilities now. The bootstrap owner rotates
// its password during auth.spec.ts, so sharing that account across specs would
// depend on file order. This standalone owner is created in the throwaway E2E
// database only — it is never part of `src/seed.ts` or a production install.

import pg from "pg";
import { hashPassword, newSalt } from "../src/auth/crypto.ts";

const { Client } = pg;

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("DATABASE_URL is required");

const email = process.env.E2E_OWNER_EMAIL ?? "e2e-owner@example.com";
const password = process.env.E2E_OWNER_PASSWORD ?? "e2e-owner-password";
const salt = newSalt();
const passwordHash = `120000:${salt}:${hashPassword(password, salt)}`;
const now = Date.now();

const client = new Client({ connectionString: databaseUrl });
await client.connect();
try {
  await client.query(
    `INSERT INTO users
       (email, password_hash, must_change_password, admin_role, tool_role, status, created_at, updated_at)
     VALUES ($1, $2, 0, 'owner', 'admin', 'active', $3, $3)
     ON CONFLICT (email) DO UPDATE SET
       password_hash = EXCLUDED.password_hash,
       must_change_password = 0,
       admin_role = 'owner',
       tool_role = 'admin',
       status = 'active',
       updated_at = EXCLUDED.updated_at`,
    [email, passwordHash, now],
  );
} finally {
  await client.end();
}

console.log(`[e2e-owner] ${email} ready`);
