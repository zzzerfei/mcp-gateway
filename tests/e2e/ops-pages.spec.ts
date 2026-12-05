import { expect, type Page, test } from "@playwright/test";
import { WORKER_URL } from "./ports.ts";

// ⑤b main-flow regression for B5a's two ops pages.
//
// The changes page and the reports page are both read-only, so the risk is in
// the 对接层: a wrong response envelope, a filter that silently drops rows, or
// a range switch that never re-queries. Those are invisible to story tests
// (mock props) and API tests (no browser).
//
// Serial with the rest of the suite: workers=1, one throwaway database. The
// restricted account is used because auth.spec.ts rotates the owner password.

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

async function issueKey(page: Page, name: string): Promise<{ id: number; raw: string }> {
  const issued = await page.request.post("/api/keys", {
    data: { name, toolRole: "restricted" },
  });
  expect(issued.status()).toBe(201);
  const body = (await issued.json()) as { raw: string; key: { id: number } };
  // The issue response carries the record shape with a placeholder id; the
  // change ledger stores the real row id. Read it back from the list so the
  // revoke change below has a unique target.
  const list = await page.request.get("/api/keys");
  const rows = (await list.json()) as Array<{ id: number; name: string }>;
  const created = rows.find((row) => row.name === name);
  expect(created?.id).toBeTruthy();
  return { id: created?.id ?? body.key.id, raw: body.raw };
}

test("Changes 页：筛选操作人、查看 before/after 详情", async ({ page }) => {
  await login(page);

  const name = `变更页-${Date.now()}`;
  const key = await issueKey(page, name);
  const revoked = await page.request.post(`/api/keys/${key.id}/revoke`, {
    data: { reason: "leave" },
  });
  expect(revoked.status()).toBe(200);

  await page.goto("/changes");
  await expect(page.getByRole("heading", { level: 1, name: "变更记录" })).toBeVisible();

  // The default window is 7 days; the change written a moment ago is inside it.
  // Filtering by actor keeps rows created by other specs out of the way.
  await page.getByLabel("操作人").fill(RESTRICTED.email);
  await page.getByRole("button", { name: "查询" }).click();
  await expect(page.getByText(/近 7 天 · 筛选后 \d+ 条变更/)).toBeVisible();

  const table = page.getByRole("table", { name: "变更记录" });
  const row = table.getByRole("row").filter({ hasText: `API Key · #${key.id}` });
  await expect(row).toBeVisible();
  await expect(row.getByText("吊销原因：leave")).toBeVisible();

  // The toolbar picker is the keyboard-accessible route to the same detail a
  // row click opens; use it to prove the drawer wiring.
  await page.getByRole("combobox", { name: "查看变更详情" }).click();
  await page
    .getByRole("option", { name: new RegExp(`API Key · #${key.id}`) })
    .first()
    .click();

  const detail = page.getByRole("dialog", {
    name: new RegExp(`变更详情 · API Key · #${key.id}`),
  });
  await expect(detail).toBeVisible();
  await expect(detail.getByText("变更前 / 变更后")).toBeVisible();
  // before is null for a revoke; the after snapshot is flattened into rows.
  // The diff renders both columns, so the label appears twice by design.
  const diff = detail.getByRole("region", { name: "变更对比" });
  await expect(diff.getByText("reason").first()).toBeVisible();
  await expect(diff.getByText("leave").first()).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(detail).not.toBeVisible();
});

test("Reports 页：四张报表卡、热点排行与区间切换", async ({ page }) => {
  await login(page);

  // Generate a tool call so the report has a real series to aggregate.
  const key = await issueKey(page, `报表页-${Date.now()}`);
  const init = await page.request.post(`${WORKER_URL}/mcp`, {
    headers: MCP_HEADERS(key.raw),
    data: {
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: { protocolVersion: "2025-06-18", clientInfo: { name: "ops-pages" } },
    },
  });
  expect(init.status()).toBe(200);
  const sessionId = init.headers()["mcp-session-id"];
  expect(sessionId).toBeTruthy();

  const called = await page.request.post(`${WORKER_URL}/mcp`, {
    headers: { ...MCP_HEADERS(key.raw), "mcp-session-id": sessionId as string },
    data: {
      jsonrpc: "2.0",
      id: 2,
      method: "tools/call",
      params: { name: "crm__customer.get", arguments: {} },
    },
  });
  expect(called.status()).toBe(200);

  // Audit writes are batched; wait for the row to reach the API before judging
  // the page. Other specs may already have calls, so count our tool only.
  await expect
    .poll(
      async () => {
        const res = await page.request.get(
          "/api/audit?tool=crm__customer.get&event=tool_call&limit=1",
        );
        return (await res.json()).total as number;
      },
      { timeout: 15_000 },
    )
    .toBeGreaterThan(0);

  await page.goto("/reports");
  await expect(page.getByRole("heading", { level: 1, name: "数据报表" })).toBeVisible();
  await expect(page.getByText("报表只读：治理动作回权限 / 工具页")).toBeVisible();

  for (const title of [
    "调用量趋势 · 7d",
    "失败率趋势 · 7d",
    "敏感触达 · 7d",
    "上游 P95 耗时 · 7d",
  ]) {
    await expect(page.getByRole("region", { name: title })).toBeVisible();
  }

  const hotTools = page.getByRole("region", { name: "热点工具" });
  await expect(hotTools.getByText("crm__customer.get").first()).toBeVisible();

  // Range is URL state: switching re-queries and updates every card title.
  await page.getByRole("radio", { name: "1天" }).click();
  await expect(page).toHaveURL(/range=1d/);
  await expect(page.getByRole("region", { name: "调用量趋势 · 1d" })).toBeVisible();

  await page.getByRole("radio", { name: "30天" }).click();
  await expect(page).toHaveURL(/range=30d/);
  await expect(page.getByRole("region", { name: "调用量趋势 · 30d" })).toBeVisible();
});
