// Environment is read once at bootstrap. Missing values fall back to safe
// development defaults, except DATABASE_URL in production where silence would
// hide a misconfigured deployment until the first request.
export interface AppConfig {
  databaseUrl: string;
  port: number;
  jwtSecret: string;
  encryptionSecret: string;
  publicOrigin: string;
  allowedOrigins: string[];
  bootstrapEmail: string;
  bootstrapPassword: string;
  smtpHost: string;
  smtpPort: number;
  smtpUser: string;
  smtpPassword: string;
  smtpFrom: string;
  testModeEmailCode: boolean;
  /** Seeds the public read-only demo account and exposes its login hint. */
  demoMode: boolean;
  maxSessions: number;
  sessionIdleTimeoutS: number;
  /** Where manual pg_dump files are written; must be a mounted volume in prod. */
  backupDir: string;
}

function intEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function loadConfig(): AppConfig {
  const isProduction = process.env.NODE_ENV === "production";
  const databaseUrl = process.env.DATABASE_URL ?? "postgres://localhost/mcp_gateway";
  if (isProduction && !process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is required in production");
  }
  return {
    databaseUrl,
    port: intEnv("PORT", 3000),
    jwtSecret: process.env.JWT_SECRET ?? "dev-only-jwt-secret-change-me",
    encryptionSecret: process.env.ENCRYPTION_SECRET ?? "dev-only-encryption-secret-change-me",
    publicOrigin: process.env.PUBLIC_ORIGIN ?? "http://localhost:5173",
    allowedOrigins: (process.env.ALLOWED_ORIGINS ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
    bootstrapEmail: process.env.BOOTSTRAP_EMAIL ?? "owner@example.com",
    bootstrapPassword: process.env.BOOTSTRAP_PASSWORD ?? "change-me-on-first-login",
    smtpHost: process.env.SMTP_HOST ?? "",
    smtpPort: intEnv("SMTP_PORT", 587),
    smtpUser: process.env.SMTP_USER ?? "",
    smtpPassword: process.env.SMTP_PASSWORD ?? "",
    smtpFrom: process.env.SMTP_FROM ?? "noreply@example.com",
    testModeEmailCode: process.env.EMAIL_CODE_TEST_MODE === "1",
    demoMode: process.env.DEMO_MODE === "1" || process.env.DEMO_MODE === "true",
    maxSessions: intEnv("MGW_MAX_SESSIONS", 5000),
    sessionIdleTimeoutS: intEnv("MGW_SESSION_IDLE_TIMEOUT_S", 3600),
    backupDir: process.env.BACKUP_DIR ?? "backups",
  };
}

export const CONFIG = Symbol("CONFIG");
