import { type APIRequestContext, expect, test } from "@playwright/test";
import { WORKER_URL } from "./ports.ts";

// ⑤b main-flow regression derived from BOT-2 and BOT-4.
//
// Serial: BOT-4 disables a tool the later assertion calls, and both share the
// one throwaway database. The restricted account is used deliberately — BOT-3
// (auth.spec.ts) rotates the bootstrap owner's password to a new value.
test.describe.configure({ mode: "serial" });

const RESTRICTED = {
  email: "restricted@example.com",
  password: "restricted-demo-password",
};

const MCP_HEADERS = (key: string) => ({
  authorization: `Bearer ${key}`,
  "content-type": "application/json",
});

async function issueRestrictedKey(request: APIRequestContext): Promise<string> {
  const login = await request.post("/api/auth/login/password", { data: RESTRICTED });
  expect(login.status()).toBe(200);
  const issued = await request.post("/api/keys", {
    data: { name: `bot-${Date.now()}`, toolRole: "restricted" },
  });
  expect(issued.status()).toBe(201);
  return (await issued.json()).raw as string;
}

async function openSession(request: APIRequestContext, key: string) {
  const init = await request.post(`${WORKER_URL}/mcp`, {
    headers: MCP_HEADERS(key),
    data: {
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: { protocolVersion: "2025-06-18", clientInfo: { name: "bot" } },
    },
  });
  expect(init.status()).toBe(200);
  const sessionId = init.headers()["mcp-session-id"];
  expect(sessionId).toBeTruthy();
  return sessionId as string;
}

test("BOT-2 restricted 角色 tools/list 与 tools/call 同源：列出即可调，未列出 FORBIDDEN", async ({
  request,
}) => {
  const key = await issueRestrictedKey(request);
  const sessionId = await openSession(request, key);
  const headers = { ...MCP_HEADERS(key), "mcp-session-id": sessionId };

  const listed = await request.post(`${WORKER_URL}/mcp`, {
    headers,
    data: { jsonrpc: "2.0", id: 2, method: "tools/list" },
  });
  expect(listed.status()).toBe(200);
  const body = (await listed.json()) as { result: { tools: Array<{ name: string }> } };
  const toolNames = body.result.tools.map((tool) => tool.name).sort();
  expect(toolNames).toEqual(["crm__customer.get", "crm__customer.list"]);

  const allowed = await request.post(`${WORKER_URL}/mcp`, {
    headers,
    data: {
      jsonrpc: "2.0",
      id: 3,
      method: "tools/call",
      params: { name: "crm__customer.get", arguments: {} },
    },
  });
  expect(allowed.status()).toBe(200);
  const allowedBody = (await allowed.json()) as {
    result: { isError: boolean; content: Array<{ text?: string }> };
  };
  expect(allowedBody.result.isError).toBe(false);
  expect(JSON.stringify(allowedBody.result.content)).toContain("mock ok");

  const forbidden = await request.post(`${WORKER_URL}/mcp`, {
    headers,
    data: {
      jsonrpc: "2.0",
      id: 4,
      method: "tools/call",
      params: { name: "crm__secret.token", arguments: {} },
    },
  });
  expect(forbidden.status()).toBe(200);
  const forbiddenBody = (await forbidden.json()) as {
    result: { isError: boolean; content: unknown };
  };
  expect(forbiddenBody.result.isError).toBe(true);
  expect(JSON.stringify(forbiddenBody.result.content)).toContain("FORBIDDEN");
});

test("BOT-4 工具目录下线工具后，MCP 调用返回 TOOL_NOT_FOUND", async ({ page, request }) => {
  await page.goto("/login");
  await page.getByLabel(/邮箱/).fill(RESTRICTED.email);
  await page.getByLabel(/^密码/).fill(RESTRICTED.password);
  await page.getByRole("button", { name: "登录" }).click();
  await expect(page).toHaveURL(/\/$/);

  await page.goto("/tools");
  await expect(page.getByRole("heading", { level: 1, name: "工具目录" })).toBeVisible();
  await expect(page.getByText("crm__customer.get").first()).toBeVisible();

  await page.getByLabel("搜索工具").fill("crm__delete_record");
  await expect(page.getByText("crm__delete_record").first()).toBeVisible();
  await page.getByRole("button", { name: "下线 crm__delete_record" }).click();
  await page.getByRole("button", { name: "确认下线" }).click();
  await expect(page.getByText(/已下线 crm__delete_record/).first()).toBeVisible();

  // The same tool must now be indistinguishable from a missing one, before
  // RBAC is even consulted (registry check is step 1 of the chain).
  const key = await issueRestrictedKey(request);
  const sessionId = await openSession(request, key);
  const called = await request.post(`${WORKER_URL}/mcp`, {
    headers: { ...MCP_HEADERS(key), "mcp-session-id": sessionId },
    data: {
      jsonrpc: "2.0",
      id: 2,
      method: "tools/call",
      params: { name: "crm__delete_record", arguments: {} },
    },
  });
  expect(called.status()).toBe(200);
  const body = (await called.json()) as { result: { isError: boolean; content: unknown } };
  expect(body.result.isError).toBe(true);
  expect(JSON.stringify(body.result.content)).toContain("TOOL_NOT_FOUND");

  // Leave the throwaway database tidy for any later spec.
  await request.post("/api/tools/crm__delete_record/override", {
    data: { enabled: true },
  });
});
