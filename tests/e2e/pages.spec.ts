import { type APIRequestContext, expect, type Page, test } from "@playwright/test";
import { WORKER_URL } from "./ports.ts";

// ⑤b main-flow regression for the two B4c pages.
//
// E2E is the only layer that exercises the 对接层: story tests mock props and
// API tests have no browser, so query hooks, cache invalidation and a real
// fetch across the Vite proxy are only proven here.
//
// Serial: both tests share the restricted account and the one throwaway DB.
// BOT-3 (auth.spec.ts) rotates the owner password, so this file stays with the
// restricted user.
test.describe.configure({ mode: "serial" });

const RESTRICTED = {
  email: "restricted@example.com",
  password: "restricted-demo-password",
};

const MCP_HEADERS = (key: string) => ({
  authorization: `Bearer ${key}`,
  "content-type": "application/json",
});

async function login(page: Page): Promise<void> {
  await page.goto("/login");
  await page.getByLabel(/邮箱/).fill(RESTRICTED.email);
  await page.getByLabel(/^密码/).fill(RESTRICTED.password);
  await page.getByRole("button", { name: "登录" }).click();
  await expect(page).toHaveURL(/\/$/);
}

async function loginRequest(request: APIRequestContext): Promise<void> {
  const login = await request.post("/api/auth/login/password", { data: RESTRICTED });
  expect(login.status()).toBe(200);
}

async function issueKey(request: APIRequestContext, name: string): Promise<string> {
  const issued = await request.post("/api/keys", {
    data: { name, toolRole: "restricted" },
  });
  expect(issued.status()).toBe(201);
  return (await issued.json()).raw as string;
}

async function openSession(request: APIRequestContext, key: string): Promise<string> {
  const init = await request.post(`${WORKER_URL}/mcp`, {
    headers: MCP_HEADERS(key),
    data: {
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: { protocolVersion: "2025-06-18", clientInfo: { name: "pages-e2e" } },
    },
  });
  expect(init.status()).toBe(200);
  const sessionId = init.headers()["mcp-session-id"];
  expect(sessionId).toBeTruthy();
  return sessionId as string;
}

async function callTool(request: APIRequestContext, key: string, sessionId: string, name: string) {
  return request.post(`${WORKER_URL}/mcp`, {
    headers: { ...MCP_HEADERS(key), "mcp-session-id": sessionId },
    data: {
      jsonrpc: "2.0",
      id: 2,
      method: "tools/call",
      params: { name, arguments: {} },
    },
  });
}

test("Keys 页：签发一次性明文、列表可见、带原因吊销", async ({ page }) => {
  await login(page);
  await page.goto("/keys");
  await expect(page.getByText(/共 \d+ 个 Key · \d+ 个有效/)).toBeVisible();

  const name = `页签测试-${Date.now()}`;
  await page.getByRole("button", { name: "签发 Key" }).click();
  await page.getByLabel(/用途名称/).fill(name);
  // The default role comes from the session, but selecting explicitly also
  // proves the role query is wired into the form.
  await page.getByRole("combobox", { name: "数据面角色" }).click();
  await page.getByRole("option", { name: "restricted" }).click();
  await page.getByRole("button", { name: "签发", exact: true }).click();

  const reveal = page.getByRole("dialog", { name: "API Key 已签发" });
  await expect(reveal).toBeVisible();
  const plaintext = (await reveal.locator("code").textContent()) ?? "";
  expect(plaintext).toMatch(/^mgw_live_/);
  await page.getByRole("button", { name: "我已妥善保存" }).click();
  await expect(reveal).not.toBeVisible();

  const row = page.getByRole("row").filter({ hasText: name });
  await expect(row).toBeVisible();
  await expect(row.getByText("有效")).toBeVisible();

  await row.getByRole("button", { name: /^吊销 / }).click();
  const revoke = page.getByRole("dialog", { name: /吊销 API Key/ });
  await expect(revoke).toBeVisible();
  await revoke.getByText("泄露", { exact: true }).click();
  await page.getByRole("button", { name: "确认吊销" }).click();
  await expect(revoke).not.toBeVisible();

  await expect(page.getByRole("row").filter({ hasText: name }).getByText("已吊销")).toBeVisible();
});

test("Audit 页：筛选、详情抽屉与 CSV 导出沿用筛选", async ({ page, request }) => {
  await login(page);
  // The APIRequestContext keeps its own cookie jar; log it in explicitly so the
  // key issue and the audit-flush poll are authenticated.
  await loginRequest(request);

  const key = await issueKey(request, `审计页-${Date.now()}`);
  const sessionId = await openSession(request, key);
  const forbidden = await callTool(request, key, sessionId, "crm__secret.token");
  expect(forbidden.status()).toBe(200);
  expect(JSON.stringify(await forbidden.json())).toContain("FORBIDDEN");
  const allowed = await callTool(request, key, sessionId, "crm__customer.get");
  expect(allowed.status()).toBe(200);

  // Audit writes are batched; poll the real API before asserting the UI.
  await expect
    .poll(
      async () => {
        const res = await request.get(
          "/api/audit?tool=crm__secret.token&event=tool_call,rbac_would_forbid&limit=1",
        );
        return (await res.json()).total as number;
      },
      { timeout: 15_000 },
    )
    .toBeGreaterThan(0);

  await page.goto("/audit");
  await expect(page.getByText(/近 24h · [\d,]+ 条/)).toBeVisible();
  await page.getByLabel("工具").fill("crm__secret.token");
  await page.getByRole("button", { name: "查询" }).click();

  const table = page.getByRole("table", { name: "审计日志" });
  await expect(table.getByText("crm__secret.token").first()).toBeVisible();
  await expect(table.getByText("FORBIDDEN").first()).toBeVisible();
  await expect(table.getByText("crm__customer.get")).toHaveCount(0);

  // Row detail: the drawer is the only way in, and it must show the Key join.
  await page.locator('button[aria-label^="查看 "]:visible').first().click();
  const detail = page.getByRole("dialog", { name: /审计详情/ });
  await expect(detail).toBeVisible();
  await expect(detail.getByText("crm__secret.token")).toBeVisible();
  await expect(detail.getByText(/mgw_live_/)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(detail).not.toBeVisible();

  // Known-fix #5: the CSV must contain the filtered rows, not the unfiltered
  // ledger. The Blob download is still surfaced as a Playwright download.
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "导出 CSV" }).click();
  const download = await downloadPromise;
  const stream = await download.createReadStream();
  if (!stream) throw new Error("CSV download stream unavailable");
  let csv = "";
  for await (const chunk of stream) csv += chunk.toString("utf8");

  const bom = String.fromCharCode(0xfeff);
  if (csv.startsWith(bom)) csv = csv.slice(bom.length);
  const lines = csv.trim().split("\n");
  expect(lines[0]).toContain("request_id");
  expect(lines.length).toBeGreaterThan(1);
  for (const line of lines.slice(1)) expect(line).toContain("crm__secret.token");
  expect(csv).not.toContain("crm__customer.get");
});
