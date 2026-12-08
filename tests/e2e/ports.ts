// One source of truth for the E2E stack's ports.
//
// Imported by both playwright.config.ts (which only needs the browser-facing
// URL) and boot.ts (which starts the processes), so the two cannot drift.
//
// The old defaults (8830 worker / 6173 vite) belong to a CanvasAgents server
// and a long-lived stack on this machine. They are legitimately taken — never
// kill the owner (testing.md). The slot formula moved to new bases; each port
// is also individually overridable when a specific port is known to be free.

/** Slot 0 is the default. A malformed value throws rather than falling back. */
export function resolveSlot(raw: string | undefined): number {
  if (raw === undefined || raw === "") return 0;
  const slot = Number(raw);
  if (!Number.isInteger(slot) || slot < 0 || slot > 99) {
    throw new Error(`E2E_SLOT must be an integer in 0..99, got ${JSON.stringify(raw)}`);
  }
  return slot;
}

function portEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw === "") return fallback;
  const port = Number(raw);
  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    throw new Error(`${name} must be an integer port, got ${JSON.stringify(raw)}`);
  }
  return port;
}

export const SLOT = resolveSlot(process.env.E2E_SLOT);
export const WORKER_PORT = portEnv("E2E_WORKER_PORT", 8840 + SLOT * 10);
export const VITE_PORT = portEnv("E2E_VITE_PORT", 6183 + SLOT * 10);
export const MOCK_PORT = portEnv("E2E_MOCK_PORT", 8848 + SLOT * 10);
// The strict authenticated upstream sits next to the mock one; 8849 never
// collides with a slot's worker (8840) or mock (8848).
export const STRICT_PORT = portEnv("E2E_STRICT_PORT", 8849 + SLOT * 10);
export const BASE_URL = `http://127.0.0.1:${VITE_PORT}`;
export const WORKER_URL = `http://127.0.0.1:${WORKER_PORT}`;

if (new Set([WORKER_PORT, VITE_PORT, MOCK_PORT, STRICT_PORT]).size !== 4) {
  throw new Error(
    `E2E ports must be distinct (worker=${WORKER_PORT}, vite=${VITE_PORT}, mock=${MOCK_PORT}, strict=${STRICT_PORT})`,
  );
}
