import { expect, test } from "@playwright/test";
import { E2E_OWNER } from "./accounts.ts";
import { BASE_URL, WORKER_URL } from "./ports.ts";

// ⑤b main-flow regression derived from BOT-1 (AC-1): a data-plane Bearer key
// completes the MCP handshake, and the Origin allowlist rejects a foreign
// browser origin with 403.
//
// The seed prints its demo keys to the boot log only, so this spec issues its
// own key — the same endpoint the console uses. Issuing is owner/admin only,
// so it uses the E2E owner fixture (boot.ts); the restricted account is a
// viewer and can no longer mint keys.

function initialize(id: number) {
  return {
    jsonrpc: "2.0",
    id,
    method: "initialize",
    params: {
      protocolVersion: "2025-06-18",
      clientInfo: { name: "bot-1", version: "1.0.0" },
    },
  };
}

test("BOT-1 Bearer Key initialize 返回 Mcp-Session-Id 与协议版本，非法 Origin 403", async ({
  request,
}) => {
  const login = await request.post("/api/auth/login/password", { data: E2E_OWNER });
  expect(login.status()).toBe(200);

  const issued = await request.post("/api/keys", {
    data: { name: `bot1-${Date.now()}`, toolRole: "restricted" },
  });
  expect(issued.status()).toBe(201);
  const key = (await issued.json()).raw as string;
  expect(key).toMatch(/^mgw_live_/);

  const init = await request.post(`${WORKER_URL}/mcp`, {
    headers: {
      authorization: `Bearer ${key}`,
      "content-type": "application/json",
    },
    data: initialize(1),
  });
  expect(init.status()).toBe(200);
  expect(init.headers()["mcp-session-id"]).toBeTruthy();
  expect(init.headers()["mcp-protocol-version"]).toBe("2025-06-18");

  const body = (await init.json()) as {
    result: { protocolVersion: string; serverInfo: { name: string } };
  };
  expect(body.result.protocolVersion).toBe("2025-06-18");
  expect(body.result.serverInfo.name).toBe("mcp-gateway");

  // A browser page on an origin outside PUBLIC_ORIGIN / ALLOWED_ORIGINS must
  // never reach the data plane (DNS-rebinding defence, AC-1 / US-7).
  const foreign = await request.post(`${WORKER_URL}/mcp`, {
    headers: {
      authorization: `Bearer ${key}`,
      "content-type": "application/json",
      origin: "https://evil.example",
    },
    data: initialize(2),
  });
  expect(foreign.status()).toBe(403);

  // The same handshake from the configured console origin is allowed; this
  // proves the 403 came from the allowlist, not from a broken request.
  const allowed = await request.post(`${WORKER_URL}/mcp`, {
    headers: {
      authorization: `Bearer ${key}`,
      "content-type": "application/json",
      origin: BASE_URL,
    },
    data: initialize(3),
  });
  expect(allowed.status()).toBe(200);
});
