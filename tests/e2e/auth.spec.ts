import { expect, test } from "@playwright/test";

// ⑤b main-flow regression: the auth boundary the whole console depends on.
// Derived from BOT-3 (email code login + old JWT invalidation) and BOT-5
// (guard redirect / logout), both against the real Postgres + API + web stack.
//
// Serial: the second test rotates the bootstrap owner's temporary password, so
// it must not race a test that logs in as that owner. Workers=1 in the config.

test.describe.configure({ mode: "serial" });

test("BOT-5 未登录跳转登录，登录后进入仪表盘，登出后再次被拦截", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/login\?redirect=%2F/);

  await page.getByLabel(/邮箱/).fill("restricted@example.com");
  await page.getByLabel(/密码/).fill("restricted-demo-password");
  await page.getByRole("button", { name: "登录" }).click();

  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", { level: 1, name: "仪表盘" })).toBeVisible();

  // AC-UI-1: ten Chinese destinations and the real admin_role.
  const nav = page.getByRole("navigation", { name: "主导航" });
  await expect(nav.getByRole("button")).toHaveCount(10);
  await expect(page.getByText("restricted@example.com").first()).toBeVisible();
  await expect(page.getByText("查看者").first()).toBeVisible();

  await page.getByRole("button", { name: "退出登录" }).click();
  await expect(page).toHaveURL(/\/login/);

  // The guard still applies after logout; /keys is not a public route.
  await page.goto("/keys");
  await expect(page).toHaveURL(/\/login\?redirect=%2Fkeys/);
});

test("BOT-3 验证码错误被拒、正确码登录、首次改密后进入仪表盘；登出后旧 JWT 失效", async ({
  page,
  request,
  context,
}) => {
  await page.goto("/login");
  await page.getByRole("radio", { name: "邮箱验证码" }).click();

  await page.getByLabel(/邮箱/).fill("owner@example.com");
  await page.getByRole("button", { name: "发送验证码" }).click();

  // The API's test mode returns the code; the page shows it in a notice.
  const notice = page.getByText(/本次验证码：\d{6}/);
  await expect(notice).toBeVisible();
  const noticeText = (await notice.textContent()) ?? "";
  const code = /(\d{6})/.exec(noticeText)?.[1] ?? "";
  expect(code).toMatch(/^\d{6}$/);

  // Wrong code is a form error, not a redirect.
  await page.getByLabel(/验证码/).fill(code === "000000" ? "111111" : "000000");
  await page.getByRole("button", { name: "登录" }).click();
  await expect(page.getByRole("alert")).toHaveText(/验证码|登录失败/);
  await expect(page).toHaveURL(/\/login/);

  // Correct code logs in, then the bootstrap owner must set a real password.
  await page.getByLabel(/验证码/).fill(code);
  await page.getByRole("button", { name: "登录" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "设置新密码" })).toBeVisible();

  await page.getByLabel(/当前密码/).fill("change-me-on-first-login");
  await page.getByLabel(/^新密码/).fill("a-brand-new-password-2026");
  await page.getByLabel(/确认新密码/).fill("a-brand-new-password-2026");
  await page.getByRole("button", { name: "修改密码并进入" }).click();

  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", { level: 1, name: "仪表盘" })).toBeVisible();
  await expect(page.getByText("owner@example.com").first()).toBeVisible();

  // Capture the access cookie before logout; the denylist must refuse it after.
  const jwt = (await context.cookies()).find((cookie) => cookie.name === "mgw_jwt");
  expect(jwt?.value).toBeTruthy();

  await page.getByRole("button", { name: "退出登录" }).click();
  await expect(page).toHaveURL(/\/login/);

  const replay = await request.get("/api/auth/me", {
    headers: { cookie: `mgw_jwt=${jwt?.value}` },
  });
  expect(replay.status()).toBe(401);
});
