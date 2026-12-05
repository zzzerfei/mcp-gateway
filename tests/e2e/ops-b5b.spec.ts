import { expect, type Page, test } from "@playwright/test";

// ⑤b main-flow regression for B5b's two ops pages.
//
// Both pages are read-only except the backup trigger, so the risk is in the
// 对接层: the breaker envelope, URL-backed filters, and the manual-backup
// mutation invalidating the history query. Story tests mock props and API tests
// have no browser, so this is the only layer that sees the wiring.
//
// Serial with the rest of the suite: workers=1, one throwaway database. The
// restricted account is used because auth.spec.ts rotates the owner password.
test.describe.configure({ mode: "serial" });

const RESTRICTED = {
  email: "restricted@example.com",
  password: "restricted-demo-password",
};

async function login(page: Page): Promise<void> {
  await page.goto("/login");
  await page.getByLabel(/邮箱/).fill(RESTRICTED.email);
  await page.getByLabel(/^密码/).fill(RESTRICTED.password);
  await page.getByRole("button", { name: "登录" }).click();
  await expect(page).toHaveURL(/\/$/);
}

test("Breaker 页：状态卡、事件空态、URL 筛选与区间切换", async ({ page }) => {
  await login(page);
  await page.goto("/breaker");
  await expect(page.getByRole("heading", { level: 1, name: "熔断事件" })).toBeVisible();

  const states = page.getByRole("region", { name: "熔断状态" });
  await expect(states).toBeVisible();
  const crm = states.getByRole("article", { name: "crm 熔断状态" });
  await expect(crm).toBeVisible();
  await expect(crm).toHaveAttribute("data-state", "closed");
  await expect(crm.getByText("闭合")).toBeVisible();
  await expect(crm.getByText("0 / 5")).toBeVisible();

  // The page says SSE is out of scope instead of faking a live connection.
  await expect(page.getByText(/实时 SSE 不在本期范围/)).toBeVisible();

  const events = page.getByRole("region", { name: "熔断事件" });
  await expect(events).toBeVisible();
  await expect(events.getByText("暂无熔断事件")).toBeVisible();

  // Filters are URL state: applying one survives a reload and narrows the table.
  await events.getByLabel("上游").fill("no-such-upstream");
  await events.getByRole("button", { name: "查询" }).click();
  await expect(page).toHaveURL(/upstream=no-such-upstream/);
  await expect(events.getByText("没有匹配的熔断事件")).toBeVisible();

  await events.getByRole("button", { name: "重置" }).click();
  await expect(page).not.toHaveURL(/upstream=/);
  await expect(events.getByText("暂无熔断事件")).toBeVisible();

  // The range is a view control and applies immediately.
  await events.getByRole("radio", { name: "30天" }).click();
  await expect(page).toHaveURL(/range=30d/);
  await expect(events.getByText(/30天 · 共 \d+ 条熔断事件/)).toBeVisible();
});

test("Backups 页：不承诺 cron，手动备份写入历史并在刷新后保留", async ({ page }) => {
  await login(page);
  await page.goto("/backups");
  await expect(page.getByRole("heading", { level: 1, name: "数据库备份" })).toBeVisible();

  // AC-UI-5: the page must not promise an automatic schedule. The header
  // description and the board note both say so.
  await expect(page.getByText(/自动备份 cron 不在本期范围/).first()).toBeVisible();
  await expect(page.getByText("暂无备份记录")).toBeVisible();

  // The manual action is real: it runs pg_dump, records a row and refreshes
  // both the history table and the summary via cache invalidation.
  await page.getByRole("button", { name: "立即备份" }).first().click();
  await expect(page.getByText(/备份完成：mgw-/)).toBeVisible();

  const table = page.getByRole("table", { name: "备份历史" });
  const row = table.getByRole("row").filter({ hasText: "mgw-" }).first();
  await expect(row).toBeVisible();
  await expect(row.getByText("成功")).toBeVisible();
  await expect(row.getByText("手动")).toBeVisible();

  const summary = page.getByRole("region", { name: "备份摘要" });
  await expect(summary).toBeVisible();
  await expect(summary.getByText("最近成功")).toBeVisible();
  await expect(summary.getByText(/不在本期范围/)).toBeVisible();

  // Real persistence, not an optimistic row: a reload reads GET /api/backups.
  await page.reload();
  await expect(page.getByRole("row").filter({ hasText: "mgw-" }).first()).toBeVisible();

  const list = await page.request.get("/api/backups");
  expect(list.status()).toBe(200);
  const body = (await list.json()) as { total: number; summary: { lastSuccess: unknown } };
  expect(body.total).toBeGreaterThanOrEqual(1);
  expect(body.summary.lastSuccess).toBeTruthy();
});
