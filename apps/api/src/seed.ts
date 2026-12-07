import { eq } from "drizzle-orm";
import { generateApiKey, hashPassword, newSalt } from "./auth/crypto.ts";
import { normalizeSort, type RuleInput } from "./auth/rbac-core.ts";
import { loadConfig } from "./config.ts";
import { createDatabase } from "./db/database.module.ts";
import {
  apiKeys,
  emailCodes,
  roleRules,
  roles,
  settings,
  toolsSnapshot,
  upstreams,
  users,
} from "./db/schema.ts";

// Idempotent seed: safe to run after every `db:migrate`. The bootstrap owner
// password is never overwritten on a re-run — only a fresh install gets it.
const ROLE_RULES: Record<string, RuleInput[]> = {
  intern: [
    { effect: "deny", pattern: "*__delete_*" },
    { effect: "deny", pattern: "*__write_*" },
    { effect: "deny", pattern: "finance__*" },
    { effect: "allow", pattern: "wiki__*" },
    { effect: "allow", pattern: "*__search" },
  ],
  support: [
    { effect: "deny", pattern: "crm__delete_*" },
    { effect: "deny", pattern: "finance__refund_*" },
    { effect: "allow", pattern: "crm__*" },
    { effect: "allow", pattern: "wiki__*" },
    { effect: "allow", pattern: "order__*" },
  ],
  admin: [
    { effect: "deny", pattern: "*__drop_*" },
    { effect: "allow", pattern: "*" },
  ],
  // Precondition for BOT-2: only crm__customer.* is visible/callable.
  restricted: [{ effect: "allow", pattern: "crm__customer.*" }],
};

// The demo account is a real viewer; its data-plane role is read-only.
// Tool names arrive in two shapes: `upstream__get_entity` and
// `upstream__entity.get`. Both must stay readable for the demo, or the seeded
// crm__customer.get/list disappear from its tools/list and the demo looks empty.
const DEMO_ROLE_RULES: RuleInput[] = [
  { effect: "deny", pattern: "*__delete_*" },
  { effect: "deny", pattern: "*__write_*" },
  { effect: "deny", pattern: "finance__*" },
  { effect: "allow", pattern: "*__get_*" },
  { effect: "allow", pattern: "*__list_*" },
  { effect: "allow", pattern: "*__*.get" },
  { effect: "allow", pattern: "*__*.list" },
  { effect: "allow", pattern: "*__search" },
  { effect: "allow", pattern: "*__*.search" },
  { effect: "allow", pattern: "wiki__*" },
];

const DEFAULT_SETTINGS: Record<string, string> = {
  "rbac.mode": "enforce",
  "outbound.mode": "blocklist",
  "outbound.allowedCidrs": "[]",
  "outbound.allowPrivateCidrs": "[]",
  "audit.batchSize": "100",
  "gateway.timeoutMs": "20000",
};

const MOCK_UPSTREAMS = [
  { name: "crm", tools: ["customer.get", "customer.list", "secret.token", "delete_record"] },
  { name: "wiki", tools: ["search"] },
  { name: "finance", tools: ["refund"] },
];

// The mock MCP upstream is started by `pnpm mock:upstream` in development and
// by the E2E booter on a slot-specific port. Letting the caller name its origin
// keeps both paths pointed at the same server without hardcoding 8788 twice.
const MOCK_ORIGIN_ENV = process.env.MOCK_UPSTREAM_ORIGIN;
const MOCK_ORIGIN = MOCK_ORIGIN_ENV ?? "http://127.0.0.1:8788";

function passwordRecord(password: string): string {
  const salt = newSalt();
  return `120000:${salt}:${hashPassword(password, salt)}`;
}

export async function seed(databaseUrl?: string): Promise<void> {
  const config = loadConfig();
  const { db, pool } = createDatabase({ ...config, ...(databaseUrl ? { databaseUrl } : {}) });
  const now = Date.now();

  try {
    // 1) bootstrap owner — first login must change the temporary password.
    const [owner] = await db
      .insert(users)
      .values({
        email: config.bootstrapEmail,
        passwordHash: passwordRecord(config.bootstrapPassword),
        mustChangePassword: 1,
        adminRole: "owner",
        toolRole: "admin",
        status: "active",
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoNothing()
      .returning();

    // A second account carries the restricted tool role used by BOT-2.
    const [restrictedUser] = await db
      .insert(users)
      .values({
        email: "restricted@example.com",
        passwordHash: passwordRecord("restricted-demo-password"),
        mustChangePassword: 0,
        adminRole: "viewer",
        toolRole: "restricted",
        status: "active",
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoNothing()
      .returning();

    // 2) roles and rules (deny group always before allow group).
    for (const [name, inputs] of Object.entries(ROLE_RULES)) {
      await db
        .insert(roles)
        .values({ name, description: name, isBuiltin: 1, createdAt: now })
        .onConflictDoNothing();
      await db.delete(roleRules).where(eq(roleRules.role, name));
      const sorted = normalizeSort(inputs);
      await db.insert(roleRules).values(
        sorted.map((rule, i) => ({
          role: name,
          effect: rule.effect,
          pattern: rule.pattern,
          sort: rule.sort,
          memo: inputs.find((r) => r.pattern === rule.pattern)?.memo ?? `seed-${name}-${i}`,
        })),
      );
    }

    // 2b) Public demo account. Only seeded when DEMO_MODE is on; it is a viewer
    // with a read-only data-plane role and cannot change its password.
    if (config.demoMode) {
      await db
        .insert(roles)
        .values({ name: "demo", description: "演示只读", isBuiltin: 1, createdAt: now })
        .onConflictDoNothing();
      await db.delete(roleRules).where(eq(roleRules.role, "demo"));
      const demoRules = normalizeSort(DEMO_ROLE_RULES);
      await db.insert(roleRules).values(
        demoRules.map((rule, i) => ({
          role: "demo",
          effect: rule.effect,
          pattern: rule.pattern,
          sort: rule.sort,
          memo: DEMO_ROLE_RULES.find((r) => r.pattern === rule.pattern)?.memo ?? `seed-demo-${i}`,
        })),
      );
      await db
        .insert(users)
        .values({
          email: "test@example.com",
          passwordHash: passwordRecord("test123456"),
          mustChangePassword: 0,
          adminRole: "viewer",
          toolRole: "demo",
          kind: "human",
          isDemo: 1,
          status: "active",
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoNothing();
    }

    // 3) settings: only insert missing keys, never overwrite operator changes.
    // The local mock upstream is loopback, which SSRF protection blocks by
    // default. Only the E2E booter sets MOCK_UPSTREAM_ORIGIN, so this exception
    // never reaches a real deployment's seed.
    const seededSettings: Record<string, string> = { ...DEFAULT_SETTINGS };
    if (MOCK_ORIGIN_ENV) seededSettings["outbound.allowPrivateCidrs"] = '["127.0.0.1/32"]';
    for (const [key, value] of Object.entries(seededSettings)) {
      await db
        .insert(settings)
        .values({ key, value, updatedBy: "seed", updatedAt: now })
        .onConflictDoNothing();
    }

    // 4) mock HTTP upstreams + snapshots so tools/list has data before any
    // upstream is contacted. The mock server lives in scripts/mock-mcp-server.ts.
    for (const upstream of MOCK_UPSTREAMS) {
      await db
        .insert(upstreams)
        .values({
          name: upstream.name,
          displayName: `${upstream.name} (mock)`,
          transport: "http",
          url: `${MOCK_ORIGIN}/mcp`,
          sensitivity: upstream.name === "finance" ? "high" : "normal",
          enabled: 1,
          owner: "seed",
          timeoutMs: 20000,
          concurrency: 20,
          lastStatus: "unknown",
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoNothing();
      await db
        .insert(toolsSnapshot)
        .values(
          upstream.tools.map((tool) => ({
            fullName: `${upstream.name}__${tool}`,
            upstream: upstream.name,
            originalName: tool,
            title: "",
            description: `${upstream.name} ${tool} (mock)`,
            // MCP clients validate this and require a JSON Schema object.
            inputSchema: JSON.stringify({ type: "object", properties: {} }),
            firstSeenAt: now,
            lastSeenAt: now,
          })),
        )
        .onConflictDoNothing();
    }

    // 5) one demo key per role. Plaintext is printed exactly once.
    const rawKeys: string[] = [];
    if (owner) {
      const key = generateApiKey();
      await db
        .insert(apiKeys)
        .values({
          userId: owner.id,
          keyHash: key.hash,
          keyPrefix: key.prefix,
          name: "seed-owner",
          team: "platform",
          toolRole: "admin",
          createdBy: "seed",
          createdAt: now,
        })
        .onConflictDoNothing();
      rawKeys.push(`${owner.email}: ${key.raw}`);
    }
    if (restrictedUser) {
      const key = generateApiKey();
      await db
        .insert(apiKeys)
        .values({
          userId: restrictedUser.id,
          keyHash: key.hash,
          keyPrefix: key.prefix,
          name: "seed-restricted",
          team: "demo",
          toolRole: "restricted",
          createdBy: "seed",
          createdAt: now,
        })
        .onConflictDoNothing();
      rawKeys.push(`${restrictedUser.email}: ${key.raw}`);
    }
    // Verification codes are never seeded — they are created on demand.
    void emailCodes;

    if (rawKeys.length > 0) {
      console.log("[seed] demo API keys (plaintext shown once):\n  " + rawKeys.join("\n  "));
    }
    console.log(
      `[seed] owner=${config.bootstrapEmail}; roles=${Object.keys(ROLE_RULES).length}; upstreams=${MOCK_UPSTREAMS.length}`,
    );
    if (config.demoMode) {
      console.log("[seed] demo account test@example.com / test123456 (DEMO_MODE=true)");
    }
  } finally {
    await pool.end();
  }
}

// Match both entry points: `tsx src/seed.ts` in development and
// `node dist/seed.js` inside the deployed image. The compiled file keeps the
// literal string, so testing only for "seed.ts" made the documented
// production command a silent no-op.
if (process.argv[1]?.endsWith("seed.ts") || process.argv[1]?.endsWith("seed.js")) {
  seed().catch((error) => {
    console.error("[seed] failed", error);
    process.exitCode = 1;
  });
}
